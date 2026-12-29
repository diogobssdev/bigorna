import { EventEmitter } from 'node:events'
import { LIMITES_CONTA, type EstadoConta, type LinhaRanking } from '../shared/api'
import { banco } from './banco'
import { totalForjado } from './evolucao'
import { ErroNuvem, chamar, encerrarSessao, entrarPeloNavegador, renovarTokens, type Servidor, type Tokens } from './nuvem'

/**
 * Conta opcional para o ranking. O que sai da máquina é só nome, XP e número
 * de cards forjados, e só depois de a pessoa escolher aparecer. O banco local
 * não muda ao entrar, sair ou trocar de conta: o progresso é da máquina.
 */

interface Dependencias {
  servidor: Servidor | null
  /** Onde o refresh token mora (criptografado pelo safeStorage no app). */
  cofre: { ler: () => Promise<string | null>; gravar: (token: string) => Promise<void>; apagar: () => Promise<void> }
  abrirNavegador: (url: string) => Promise<void>
}

/** Renova um pouco antes de vencer, para o pedido não chegar atrasado. */
const FOLGA_MS = 60_000
const ESPERA_PUBLICAR_MS = 5_000
const BOAS_VINDAS = 'boas-vindas-conta'

/** Banco recém-criado: a pessoa é nova e vai ver a tela de boas-vindas (mesmo se fechar antes de responder). */
export function marcarBoasVindas(): void {
  banco().prepare('INSERT OR IGNORE INTO contadores (nome, valor) VALUES (?, 1)').run(BOAS_VINDAS)
}

export type Conta = ReturnType<typeof criarConta>

export function criarConta({ servidor, cofre, abrirNavegador }: Dependencias) {
  const mudancas = new EventEmitter()
  let fase: EstadoConta['fase'] = servidor ? 'fora' : 'indisponivel'
  let perfil: { nome: string; visivel: boolean } | null = null
  let erro: string | null = null
  let renovacao: string | null = null
  let tokens: Tokens | null = null
  let renovando: Promise<string> | null = null
  let publicado = ''
  let espera: NodeJS.Timeout | undefined
  let login: AbortController | null = null

  const estado = (): EstadoConta => ({
    fase,
    nome: perfil?.nome ?? null,
    visivel: perfil?.visivel ?? false,
    boasVindas: servidor !== null && banco().prepare('SELECT 1 FROM contadores WHERE nome = ?').get(BOAS_VINDAS) !== undefined,
    erro
  })
  const avisar = (): void => void mudancas.emit('mudou', estado())

  async function guardar(novos: Tokens): Promise<void> {
    tokens = novos
    renovacao = novos.renovacao
    await cofre.gravar(novos.renovacao)
  }

  async function esquecer(motivo: string | null): Promise<void> {
    clearTimeout(espera)
    tokens = null
    renovacao = null
    perfil = null
    publicado = ''
    fase = 'fora'
    erro = motivo
    await cofre.apagar()
    avisar()
  }

  /**
   * O refresh token só vale uma vez, e usar um velho derruba a sessão: quem
   * pedir ao mesmo tempo espera a mesma renovação.
   */
  function acesso(): Promise<string> {
    if (!servidor || !renovacao) return Promise.reject(new ErroNuvem('Entre na sua conta primeiro'))
    if (tokens && tokens.venceEm - Date.now() > FOLGA_MS) return Promise.resolve(tokens.acesso)
    const usado = renovacao
    renovando ??= renovarTokens(servidor, usado)
      .then(async (novos) => {
        // Saiu da conta enquanto o servidor respondia: não ressuscita o login.
        if (renovacao !== usado) throw new ErroNuvem('Entre na sua conta primeiro')
        await guardar(novos)
        return novos.acesso
      })
      .catch(async (e: unknown) => {
        if (e instanceof ErroNuvem && e.recusado && renovacao === usado) {
          await esquecer('Seu login venceu. Entre de novo; seu progresso continua aqui.')
        }
        throw e
      })
      .finally(() => {
        renovando = null
      })
    return renovando
  }

  async function rpc(funcao: string, corpo: object = {}): Promise<unknown> {
    const token = await acesso()
    return chamar(servidor as Servidor, funcao, corpo, token)
  }

  async function carregarPerfil(): Promise<void> {
    const [linha] = (await rpc('minha_conta')) as { nome: string; visivel: boolean }[]
    if (!linha) throw new ErroNuvem('Sua conta não foi encontrada no servidor')
    if (fase !== 'dentro') return
    perfil = { nome: linha.nome, visivel: linha.visivel }
    erro = null
    avisar()
  }

  async function publicar(): Promise<void> {
    if (!perfil?.visivel) return
    const { xp, cards } = totalForjado()
    const chave = `${xp}/${cards}`
    if (chave === publicado) return
    await rpc('publicar_xp', { p_xp: xp, p_cards: cards })
    publicado = chave
  }

  function anotarErro(e: unknown): void {
    // O motivo de um login vencido já foi posto por esquecer().
    if (fase !== 'dentro') return
    erro = e instanceof Error ? e.message : String(e)
    avisar()
  }

  return {
    mudancas,
    estado,

    /** Retoma o login guardado. Sem internet a conta segue aberta e tenta de novo depois. */
    async iniciar(): Promise<void> {
      if (!servidor) return
      renovacao = await cofre.ler()
      if (!renovacao) return
      fase = 'dentro'
      avisar()
      await carregarPerfil().then(publicar).catch(anotarErro)
    },

    async entrar(): Promise<void> {
      if (!servidor) throw new ErroNuvem('Esta versão da Bigorna saiu sem o servidor do ranking')
      if (fase === 'dentro') return
      login?.abort()
      const meu = new AbortController()
      login = meu
      fase = 'entrando'
      erro = null
      avisar()
      try {
        const novos = await entrarPeloNavegador(servidor, abrirNavegador, meu.signal)
        if (meu.signal.aborted) return
        await guardar(novos)
        fase = 'dentro'
        avisar()
        await carregarPerfil().then(publicar).catch(anotarErro)
      } catch (e) {
        // Cancelado, ou trocado por uma tentativa mais nova: não é erro para mostrar.
        if (login !== meu || meu.signal.aborted) return
        fase = 'fora'
        erro = e instanceof Error ? e.message : String(e)
        avisar()
      } finally {
        if (login === meu) login = null
      }
    },

    cancelar(): void {
      if (fase !== 'entrando') return
      login?.abort()
      fase = 'fora'
      avisar()
    },

    async sair(): Promise<void> {
      if (fase !== 'dentro') return
      const token = await acesso().catch(() => null)
      await esquecer(null)
      if (servidor && token) await encerrarSessao(servidor, token).catch(() => undefined)
    },

    async salvarPerfil(nome: unknown, visivel: unknown): Promise<void> {
      const limpo = typeof nome === 'string' ? nome.trim() : ''
      if (limpo.length < LIMITES_CONTA.nomeMin || limpo.length > LIMITES_CONTA.nomeMax) {
        throw new ErroNuvem(`O nome precisa ter de ${LIMITES_CONTA.nomeMin} a ${LIMITES_CONTA.nomeMax} caracteres`)
      }
      if (typeof visivel !== 'boolean') throw new ErroNuvem('Dados inválidos')
      // Garante a linha no servidor: o perfil pode não ter carregado (sem internet ao abrir).
      if (!perfil) await carregarPerfil()
      await rpc('salvar_perfil', { p_nome: limpo, p_visivel: visivel })
      perfil = { nome: limpo, visivel }
      erro = null
      avisar()
      await publicar().catch(anotarErro)
    },

    async apagar(): Promise<void> {
      await rpc('apagar_conta')
      await esquecer(null)
    },

    concluirBoasVindas(): void {
      banco().prepare('DELETE FROM contadores WHERE nome = ?').run(BOAS_VINDAS)
      avisar()
    },

    async ranking(): Promise<LinhaRanking[]> {
      if (!perfil) await carregarPerfil()
      // Publica antes de ler: a sua linha aparece com o XP de agora.
      await publicar()
      return (await rpc('ranking')) as LinhaRanking[]
    },

    /** Um card mudou: publica daqui a pouco, juntando mudanças seguidas num pedido só. */
    agendarPublicacao(): void {
      if (!perfil?.visivel) return
      clearTimeout(espera)
      espera = setTimeout(() => void publicar().catch(() => undefined), ESPERA_PUBLICAR_MS)
    },

    parar(): void {
      clearTimeout(espera)
      login?.abort()
    }
  }
}
