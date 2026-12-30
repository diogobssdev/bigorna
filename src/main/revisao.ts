import { EventEmitter } from 'node:events'
import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { LIMITES_REVISAO, type ResultadoVolta, type RevisaoTarefa } from '../shared/api'
import { lerDiff, type ArquivoDiff } from '../shared/diff'
import { mensagemSugerida, resumoDaRevisao } from '../shared/revisao'
import {
  arvoreDoCheckpoint,
  checkpointPorId,
  criarCheckpoint,
  liberarCheckpoint,
  naFila,
  protegerCheckpoint,
  voltarAoCheckpoint
} from './checkpoints'
import { arvoreAtual, arvoreComCaminhos, commitarCaminhos, diffEntre, mudancasEntre, raizDoRepo } from './checkpointsGit'
import {
  ErroKanban,
  definirRevisaoDoCard,
  lerCard,
  listarProjetos,
  moverCard,
  projetoDoCard,
  registrarEventoExterno,
  texto
} from './kanban'

/**
 * A tarefa de cada aba: checkpoint no início, revisão no fim.
 *
 * Como cada CLI avisa o fim da tarefa:
 * - Claude Code: o hook `Stop` (fim de cada resposta), que a Bigorna já
 *   instala nas sessões que abre; ia.ts repassa como "fim-tarefa".
 * - Qualquer outra CLI, ou o Claude digitado sem os hooks: o botão
 *   "Revisar" da aba, que abre o mesmo painel.
 * O início é o botão "Abrir Claude Code", o primeiro pedido (hook
 * UserPromptSubmit) ou "Marcar início" no painel.
 */

export const avisosRevisao = new EventEmitter()

interface TarefaDaAba {
  /** webContents que abriu o terminal: só ele lê e age nesta revisão. */
  dono: number
  cardId: string | null
  projetoId: string | null
  pasta: string
  /** Checkpoint do início da tarefa (muda depois de aprovar). */
  base: number | null
  jaAprovou: boolean
  preparando: Promise<void> | null
}

const abas = new Map<number, TarefaDaAba>()

function mesmaOuDentro(pasta: string, raiz: string): boolean {
  const p = resolve(pasta).toLowerCase()
  const r = resolve(raiz).toLowerCase()
  return p === r || p.startsWith(`${r}\\`) || p.startsWith(`${r}/`)
}

/** Projeto da aba: o do card, o da aba, ou o cadastrado que contém a pasta (worktree fica ao lado, então o do card resolve). */
function projetoDaPasta(pasta: string): string | null {
  const candidatos = listarProjetos().filter((p) => mesmaOuDentro(pasta, p.pasta))
  candidatos.sort((a, b) => b.pasta.length - a.pasta.length)
  return candidatos[0]?.id ?? null
}

export function registrarTarefaDaAba(terminalId: number, dados: { dono: number; cardId: string | null; projetoId: string | null; pasta: string }): void {
  const doCard = dados.cardId ? projetoDoCard(dados.cardId)?.id : undefined
  const projetoId = dados.projetoId ?? doCard ?? projetoDaPasta(dados.pasta)
  abas.set(terminalId, { ...dados, projetoId, base: null, jaAprovou: false, preparando: null })
}

/** A aba mudou de card: aprovar e desfazer passam a mexer no novo. */
export function trocarCardDaTarefa(terminalId: number, cardId: string): void {
  const aba = abas.get(terminalId)
  if (aba) aba.cardId = cardId
}

/** Projeto da aba, já resolvido pelo card ou pela pasta. */
export function projetoDaAba(terminalId: number): string | null {
  return abas.get(terminalId)?.projetoId ?? null
}

export function esquecerTarefaDaAba(terminalId: number): void {
  const aba = abas.get(terminalId)
  if (aba?.base) liberarCheckpoint(aba.base)
  abas.delete(terminalId)
}

function trocarBase(aba: TarefaDaAba, id: number): void {
  if (aba.base) liberarCheckpoint(aba.base)
  protegerCheckpoint(id)
  aba.base = id
}

function abaDoDono(terminalId: unknown, dono: number): { id: number; aba: TarefaDaAba } {
  if (typeof terminalId !== 'number' || !Number.isInteger(terminalId)) throw new ErroKanban('Terminal inválido')
  const aba = abas.get(terminalId)
  if (!aba || aba.dono !== dono) throw new ErroKanban('Esta aba não está mais aberta')
  return { id: terminalId, aba }
}

async function novaBase(terminalId: number, aba: TarefaDaAba): Promise<void> {
  if (!aba.projetoId) return
  const criado = await criarCheckpoint({
    projetoId: aba.projetoId,
    pasta: aba.pasta,
    cardId: aba.cardId,
    origem: 'tarefa',
    descricao: aba.cardId ? `Início da tarefa no ${aba.cardId}` : 'Início da tarefa'
  })
  if (!criado || !abas.has(terminalId)) return
  trocarBase(aba, criado.id)
  aba.jaAprovou = false
  if (aba.cardId) {
    definirRevisaoDoCard(aba.cardId, { checkpointId: criado.id })
    registrarEventoExterno(aba.cardId, 'sessao', 'sistema', `Checkpoint #${criado.id} guardado antes da tarefa`)
  }
}

/**
 * Garante o checkpoint de início da tarefa da aba (só cria se ainda não há).
 * Chamado antes de abrir o Claude e a cada pedido novo; pasta sem git não faz nada.
 */
export function garantirBase(terminalId: number): Promise<void> {
  const aba = abas.get(terminalId)
  if (!aba || aba.base || !aba.projetoId) return Promise.resolve()
  aba.preparando ??= novaBase(terminalId, aba)
    .catch(() => undefined)
    .finally(() => {
      aba.preparando = null
    })
  return aba.preparando
}

/* ───────────── o que mudou ───────────── */

/** Diff maior que isto vem só com a lista de arquivos. */
const MAX_DIFF_BYTES = 8 * 1024 * 1024

interface Estado {
  raiz: string
  arvoreBase: string
  arvoreAgora: string
  arquivos: ArquivoDiff[]
  cortado: boolean
}

async function estadoDaTarefa(aba: TarefaDaAba): Promise<Estado | null> {
  if (!aba.base) return null
  const base = arvoreDoCheckpoint(aba.base)
  if (!base || !existsSync(base.pasta)) return null
  return naFila(base.pasta, async () => {
    const arvoreAgora = await arvoreAtual(base.pasta)
    try {
      const texto = await diffEntre(base.pasta, base.arvore, arvoreAgora, MAX_DIFF_BYTES)
      const arquivos = lerDiff(texto)
      return { raiz: base.pasta, arvoreBase: base.arvore, arvoreAgora, arquivos, cortado: arquivos.some((a) => a.cortado) }
    } catch {
      // Grande demais para mostrar: a lista de arquivos ainda serve para aprovar ou desfazer.
      const mudancas = await mudancasEntre(base.pasta, base.arvore, arvoreAgora)
      const estados = { A: 'criado', D: 'apagado', M: 'alterado', T: 'alterado' } as const
      const arquivos: ArquivoDiff[] = mudancas.map((m) => ({
        caminho: m.caminho,
        caminhoAntes: null,
        estado: estados[m.status],
        binario: false,
        entrou: 0,
        saiu: 0,
        trechos: [],
        cortado: true
      }))
      return { raiz: base.pasta, arvoreBase: base.arvore, arvoreAgora, arquivos, cortado: true }
    }
  })
}

/** O Claude Code terminou uma resposta: se a tarefa mudou arquivos, a janela abre a revisão. Devolve se mudou. */
export async function aoTerminarTarefa(terminalId: number): Promise<boolean> {
  const aba = abas.get(terminalId)
  if (!aba?.base) return false
  const base = arvoreDoCheckpoint(aba.base)
  if (!base || !existsSync(base.pasta)) return false
  const mudou = await naFila(base.pasta, async () => (await mudancasEntre(base.pasta, base.arvore, await arvoreAtual(base.pasta))).length > 0).catch(
    () => false
  )
  if (mudou && abas.has(terminalId)) avisosRevisao.emit('pronta', { terminalId, dono: aba.dono })
  return mudou
}

export async function lerRevisao(terminalId: unknown, dono: number): Promise<RevisaoTarefa> {
  const { id, aba } = abaDoDono(terminalId, dono)
  const card = aba.cardId ? lerCard(aba.cardId)?.card : undefined
  const vazio: RevisaoTarefa = {
    terminalId: id,
    estado: 'ok',
    cardId: aba.cardId,
    tituloCard: card?.titulo ?? null,
    projetoId: aba.projetoId,
    checkpoint: aba.base ? checkpointPorId(aba.base) : null,
    arquivos: [],
    resumo: '',
    mensagemSugerida: '',
    cortado: false,
    jaAprovou: aba.jaAprovou
  }
  if (!aba.projetoId) return { ...vazio, estado: 'sem-projeto' }
  if (!(await raizDoRepo(aba.pasta))) return { ...vazio, estado: 'sem-git' }
  const estado = await estadoDaTarefa(aba)
  if (!estado) return { ...vazio, estado: 'sem-base', checkpoint: null }
  return {
    ...vazio,
    arquivos: estado.arquivos,
    cortado: estado.cortado,
    resumo: resumoDaRevisao(estado.arquivos),
    mensagemSugerida: mensagemSugerida(estado.arquivos, card ? { id: card.id, titulo: card.titulo } : null)
  }
}

/** Começa uma tarefa nova nesta aba agora (para CLIs sem hooks, ou para recomeçar a conta). */
export async function marcarInicio(terminalId: unknown, dono: number): Promise<void> {
  const { id, aba } = abaDoDono(terminalId, dono)
  if (!aba.projetoId) throw new ErroKanban('Esta aba não é de um projeto: abra o terminal num projeto para ter checkpoints')
  if (!(await raizDoRepo(aba.pasta))) throw new ErroKanban('A pasta desta aba não é um repositório git')
  await aba.preparando
  await novaBase(id, aba)
}

/* ───────────── ações ───────────── */

function lerCaminhos(valor: unknown): string[] | null {
  if (valor === null || valor === undefined) return null
  if (!Array.isArray(valor) || valor.length > LIMITES_REVISAO.arquivos || valor.some((c) => typeof c !== 'string')) {
    throw new ErroKanban('Lista de arquivos inválida')
  }
  return valor as string[]
}

export async function aprovar(terminalId: unknown, dono: number, caminhos: unknown, mensagem: unknown): Promise<{ commit: string }> {
  const { aba } = abaDoDono(terminalId, dono)
  const escolhidos = lerCaminhos(caminhos)
  const texto_ = texto(mensagem, 'Mensagem do commit', LIMITES_REVISAO.mensagem, true)
  const estado = await estadoDaTarefa(aba)
  if (!estado || !aba.base) throw new ErroKanban('Esta aba não tem checkpoint de início')
  // Só arquivos que de fato mudaram na tarefa: nada vindo da tela vira caminho solto.
  const porCaminho = new Map(estado.arquivos.map((a) => [a.caminho, a]))
  const arquivos = escolhidos === null ? estado.arquivos : escolhidos.map((c) => porCaminho.get(c))
  if (arquivos.length === 0) throw new ErroKanban('Nada para aprovar')
  if (arquivos.some((a) => !a)) throw new ErroKanban('Um dos arquivos não está mais entre as mudanças; abra a revisão de novo')
  const lista = (arquivos as ArquivoDiff[]).flatMap((a) => (a.caminhoAntes ? [a.caminhoAntes, a.caminho] : [a.caminho]))

  const baseAntiga = aba.base
  const { commit, arvoreNova } = await naFila(estado.raiz, async () => {
    const hash = await commitarCaminhos(estado.raiz, lista, texto_)
    return { commit: hash, arvoreNova: await arvoreComCaminhos(estado.raiz, estado.arvoreBase, lista) }
  })
  aba.jaAprovou = true
  // A referência da tarefa passa a ser "o início + o que foi aprovado": o que sobrar continua para revisar.
  if (aba.projetoId) {
    const resumo = texto_.split('\n')[0].slice(0, 120)
    const novo = await criarCheckpoint(
      { projetoId: aba.projetoId, pasta: estado.raiz, cardId: aba.cardId, origem: 'aprovado', descricao: `Aprovado: ${resumo}` },
      arvoreNova
    ).catch(() => null)
    if (novo) trocarBase(aba, novo.id)
  }
  if (aba.cardId && lerCard(aba.cardId)) {
    const curto = commit.slice(0, 7)
    definirRevisaoDoCard(aba.cardId, { commitAprovado: commit, checkpointId: baseAntiga })
    registrarEventoExterno(
      aba.cardId,
      'sessao',
      'voce',
      `Aprovado na revisão: commit ${curto} com ${lista.length === 1 ? '1 arquivo' : `${lista.length} arquivos`} (checkpoint #${baseAntiga})`
    )
    if (lerCard(aba.cardId)?.card.coluna !== 'Feito') moverCard(aba.cardId, 'Feito', 0, 'voce')
  }
  return { commit }
}

export async function desfazer(terminalId: unknown, dono: number): Promise<ResultadoVolta> {
  const { aba } = abaDoDono(terminalId, dono)
  if (!aba.base) throw new ErroKanban('Esta aba não tem checkpoint de início')
  await aba.preparando
  const resultado = await voltarAoCheckpoint(aba.base, 'Antes de desfazer a tarefa')
  if (aba.cardId && lerCard(aba.cardId)) {
    registrarEventoExterno(aba.cardId, 'sessao', 'voce', `Tarefa desfeita: arquivos de volta ao checkpoint #${aba.base}`)
    // Com parte já aprovada, o card fica onde está: só o resto foi descartado.
    if (!aba.jaAprovou && lerCard(aba.cardId)?.card.coluna !== 'A fazer') moverCard(aba.cardId, 'A fazer', 0, 'voce')
  }
  return resultado
}
