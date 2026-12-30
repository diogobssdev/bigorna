import { useCallback, useEffect, useState } from 'react'
import type { ConfigEvals, EvalResumo, Licao } from '../../shared/evals'
import type { Prompt } from '../../shared/prompts'
import type {
  Automacao,
  Card,
  CardDetalhe,
  ConversaAntiga,
  Disparo,
  EstadoAtualizacao,
  EstadoConta,
  LinhaDoTempo,
  MetricasSprint,
  NovoSprint,
  PerfilConta,
  Projeto,
  RecorteSprint,
  ResumoEvolucao,
  SessaoIa,
  UsoDaConta,
  UsoIa
} from '../../shared/api'

/**
 * Dados vivos do main. Cada hook lê uma vez e relê quando o main avisa que
 * algo mudou, venha a mudança do app ou da IA pelo MCP.
 */

export function useCards(): Card[] | null {
  const [cards, setCards] = useState<Card[] | null>(null)
  useEffect(() => {
    let vivo = true
    const carregar = (): void => {
      window.bigorna.kanban
        .listar()
        .then((lista) => vivo && setCards(lista))
        .catch(() => vivo && setCards([]))
    }
    carregar()
    const parar = window.bigorna.kanban.aoMudar(carregar)
    return () => {
      vivo = false
      parar()
    }
  }, [])
  return cards
}

export function useCard(id: string | null): { detalhe: CardDetalhe | null; recarregar: () => void } {
  const [detalhe, setDetalhe] = useState<CardDetalhe | null>(null)
  const [versao, setVersao] = useState(0)
  const recarregar = useCallback(() => setVersao((v) => v + 1), [])

  useEffect(() => {
    if (!id) {
      setDetalhe(null)
      return
    }
    let vivo = true
    const carregar = (): void => {
      window.bigorna.kanban
        .ler(id)
        .then((lido) => vivo && setDetalhe(lido))
        .catch(() => vivo && setDetalhe(null))
    }
    carregar()
    const parar = window.bigorna.kanban.aoMudar(carregar)
    return () => {
      vivo = false
      parar()
    }
  }, [id, versao])

  return { detalhe, recarregar }
}

/** Métricas do Sprint de um projeto (ou de todos): relidas quando um card muda (o MCP também avisa) e a cada hora, para o dia virar. */
export function useMetricas(recorte: RecorteSprint): { metricas: MetricasSprint | null; novoSprint: (novo: NovoSprint) => Promise<void> } {
  const [metricas, setMetricas] = useState<MetricasSprint | null>(null)
  useEffect(() => {
    let vivo = true
    const carregar = (): void => {
      window.bigorna.metricas
        .ler(recorte)
        .then((m) => vivo && setMetricas(m))
        .catch(() => undefined)
    }
    carregar()
    const parar = window.bigorna.kanban.aoMudar(carregar)
    const relogio = window.setInterval(carregar, 60 * 60 * 1000)
    return () => {
      vivo = false
      parar()
      window.clearInterval(relogio)
    }
  }, [recorte])
  const novoSprint = useCallback(
    async (novo: NovoSprint): Promise<void> => {
      setMetricas(await window.bigorna.metricas.novoSprint(novo, recorte))
    },
    [recorte]
  )
  return { metricas, novoSprint }
}

export function useProjetos(): Projeto[] {
  const [projetos, setProjetos] = useState<Projeto[]>([])
  useEffect(() => {
    let vivo = true
    const carregar = (): void => {
      window.bigorna.projetos
        .listar()
        .then((lista) => vivo && setProjetos(lista))
        .catch(() => undefined)
    }
    carregar()
    const parar = window.bigorna.projetos.aoMudar(carregar)
    return () => {
      vivo = false
      parar()
    }
  }, [])
  return projetos
}

/** Prompts globais e do projeto (null = só os globais), sempre em dia com o banco. */
export function usePrompts(projetoId: string | null): Prompt[] | null {
  const [prompts, setPrompts] = useState<Prompt[] | null>(null)
  useEffect(() => {
    let vivo = true
    const carregar = (): void => {
      window.bigorna.prompts
        .listar(projetoId)
        .then((lista) => vivo && setPrompts(lista))
        .catch(() => undefined)
    }
    carregar()
    const parar = window.bigorna.prompts.aoMudar(carregar)
    return () => {
      vivo = false
      parar()
    }
  }, [projetoId])
  return prompts
}

/** Evals, lições e ajustes; relidos quando o juiz termina ou uma lição muda. null = lendo. */
export function useEvals(): { evals: EvalResumo[]; licoes: Licao[]; config: ConfigEvals } | null {
  const [estado, setEstado] = useState<{ evals: EvalResumo[]; licoes: Licao[]; config: ConfigEvals } | null>(null)
  useEffect(() => {
    let vivo = true
    const carregar = (): void => {
      Promise.all([window.bigorna.evals.listar(), window.bigorna.evals.licoes(), window.bigorna.evals.config()])
        .then(([evals, licoes, config]) => vivo && setEstado({ evals, licoes, config }))
        .catch(() => undefined)
    }
    carregar()
    const parar = window.bigorna.evals.aoMudar(carregar)
    return () => {
      vivo = false
      parar()
    }
  }, [])
  return estado
}

export function usePerfis(): PerfilConta[] {
  const [perfis, setPerfis] = useState<PerfilConta[]>([])
  useEffect(() => {
    let vivo = true
    const carregar = (): void => {
      window.bigorna.perfis
        .listar()
        .then((lista) => vivo && setPerfis(lista))
        .catch(() => undefined)
    }
    carregar()
    const parar = window.bigorna.perfis.aoMudar(carregar)
    return () => {
      vivo = false
      parar()
    }
  }, [])
  return perfis
}

/** Regras e registro de disparos, relidos a cada mudança (inclusive o contador de hoje). */
export function useAutomacoes(): { automacoes: Automacao[]; disparos: Disparo[] } {
  const [estado, setEstado] = useState<{ automacoes: Automacao[]; disparos: Disparo[] }>({ automacoes: [], disparos: [] })
  useEffect(() => {
    let vivo = true
    const carregar = (): void => {
      Promise.all([window.bigorna.automacoes.listar(), window.bigorna.automacoes.disparos()])
        .then(([automacoes, disparos]) => vivo && setEstado({ automacoes, disparos }))
        .catch(() => undefined)
    }
    carregar()
    const parar = window.bigorna.automacoes.aoMudar(carregar)
    return () => {
      vivo = false
      parar()
    }
  }, [])
  return estado
}

/** Conversas antigas do Claude Code, para retomar; relidas quando uma começa, avança ou fecha. */
export function useHistorico(): ConversaAntiga[] | null {
  const [conversas, setConversas] = useState<ConversaAntiga[] | null>(null)
  useEffect(() => {
    let vivo = true
    const carregar = (): void => {
      window.bigorna.historico
        .listar()
        .then((lista) => vivo && setConversas(lista))
        .catch(() => vivo && setConversas([]))
    }
    carregar()
    const parar = window.bigorna.historico.aoMudar(carregar)
    return () => {
      vivo = false
      parar()
    }
  }, [])
  return conversas
}

/**
 * Checkpoints de um projeto, lidos só com o painel aberto: contar o que
 * mudou depois de cada um custa um `git add` num índice temporário.
 */
export function useLinhaDoTempo(projetoId: string | null, aberto: boolean): { linha: LinhaDoTempo | null; erro: string | null; recarregar: () => void } {
  const [linha, setLinha] = useState<LinhaDoTempo | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [versao, setVersao] = useState(0)
  const recarregar = useCallback(() => setVersao((v) => v + 1), [])
  useEffect(() => {
    if (!projetoId || !aberto) {
      setLinha(null)
      return
    }
    let vivo = true
    const carregar = (): void => {
      window.bigorna.checkpoints
        .listar(projetoId)
        .then((lida) => {
          if (!vivo) return
          setLinha(lida)
          setErro(null)
        })
        .catch((e: unknown) => vivo && setErro(mensagemDeErro(e)))
    }
    carregar()
    const parar = window.bigorna.checkpoints.aoMudar(carregar)
    return () => {
      vivo = false
      parar()
    }
  }, [projetoId, aberto, versao])
  return { linha, erro, recarregar }
}

/** XP e níveis: relê quando um card muda, porque o XP sai dos cards forjados. */
export function useEvolucao(): ResumoEvolucao | null {
  const [resumo, setResumo] = useState<ResumoEvolucao | null>(null)
  useEffect(() => {
    let vivo = true
    const carregar = (): void => {
      window.bigorna.evolucao
        .resumo()
        .then((r) => vivo && setResumo(r))
        .catch(() => undefined)
    }
    carregar()
    const parar = window.bigorna.kanban.aoMudar(carregar)
    return () => {
      vivo = false
      parar()
    }
  }, [])
  return resumo
}

export function useSessoesIa(): SessaoIa[] {
  const [sessoes, setSessoes] = useState<SessaoIa[]>([])
  useEffect(() => {
    let vivo = true
    window.bigorna.ia
      .listar()
      .then((lista) => vivo && setSessoes(lista))
      .catch(() => undefined)
    const parar = window.bigorna.ia.aoMudar((lista) => vivo && setSessoes(lista))
    return () => {
      vivo = false
      parar()
    }
  }, [])
  return sessoes
}

/** Limites por conta: relidos a cada notícia da IA e a cada minuto, para o "renovou" aparecer na hora. */
export function useLimites(): UsoDaConta[] {
  const [contas, setContas] = useState<UsoDaConta[]>([])
  useEffect(() => {
    let vivo = true
    const carregar = (): void => {
      window.bigorna.ia
        .limites()
        .then((lidas) => vivo && setContas(lidas))
        .catch(() => undefined)
    }
    carregar()
    const parar = window.bigorna.ia.aoMudar(carregar)
    const relogio = window.setInterval(carregar, 60_000)
    return () => {
      vivo = false
      parar()
      window.clearInterval(relogio)
    }
  }, [])
  return contas
}

const SEM_CONTA: EstadoConta = { fase: 'indisponivel', nome: null, visivel: false, boasVindas: false, erro: null }

/** Conta do ranking; null só enquanto a primeira leitura não chega. */
export function useConta(): EstadoConta | null {
  const [conta, setConta] = useState<EstadoConta | null>(null)
  useEffect(() => {
    let vivo = true
    window.bigorna.conta
      .ler()
      .then((lida) => vivo && setConta(lida))
      // Sem resposta, o app abre do mesmo jeito, só sem o ranking.
      .catch(() => vivo && setConta(SEM_CONTA))
    const parar = window.bigorna.conta.aoMudar((nova) => vivo && setConta(nova))
    return () => {
      vivo = false
      parar()
    }
  }, [])
  return conta
}

export function useAtualizacao(): EstadoAtualizacao {
  const [estado, setEstado] = useState<EstadoAtualizacao>({ fase: 'parada' })
  useEffect(() => {
    let vivo = true
    window.bigorna.atualizacao
      .ler()
      .then((lido) => vivo && setEstado(lido))
      .catch(() => undefined)
    const parar = window.bigorna.atualizacao.aoMudar((novo) => vivo && setEstado(novo))
    return () => {
      vivo = false
      parar()
    }
  }, [])
  return estado
}

/** Primeira procura um pouco depois de abrir, para não disputar com o início do app. */
const ESPERA_PRIMEIRA_PROCURA_MS = 15 * 1000
const INTERVALO_PROCURA_MS = 4 * 60 * 60 * 1000

/** Procura versão nova ao abrir e a cada 4 horas, se a preferência estiver ligada. */
export function useProcurarAtualizacao(ligada: boolean): void {
  useEffect(() => {
    if (!ligada) return
    const procurar = (): void => void window.bigorna.atualizacao.procurar().catch(() => undefined)
    const primeira = window.setTimeout(procurar, ESPERA_PRIMEIRA_PROCURA_MS)
    const depois = window.setInterval(procurar, INTERVALO_PROCURA_MS)
    return () => {
      window.clearTimeout(primeira)
      window.clearInterval(depois)
    }
  }, [ligada])
}

/** O status mais urgente entre as sessões de um card: esperando você vence trabalhando. */
export function estadoDoCard(sessoes: SessaoIa[], cardId: string): SessaoIa['estado'] | null {
  const doCard = sessoes.filter((s) => s.cardId === cardId)
  if (doCard.some((s) => s.estado === 'esperando')) return 'esperando'
  if (doCard.some((s) => s.estado === 'trabalhando')) return 'trabalhando'
  if (doCard.length) return 'terminou'
  return null
}

export const ROTULO_IA: Record<SessaoIa['estado'], string> = {
  trabalhando: 'IA trabalhando',
  esperando: 'Esperando você',
  terminou: 'IA terminou'
}

/** "contexto 42% · US$ 0,12": o uso de uma sessão numa linha. */
export function resumoUso(uso: UsoIa | null): string | null {
  if (!uso) return null
  const partes: string[] = []
  if (uso.contextoPct !== null) partes.push(`contexto ${Math.round(uso.contextoPct)}%`)
  if (uso.custoUsd !== null) {
    partes.push(uso.custoUsd.toLocaleString('pt-BR', { style: 'currency', currency: 'USD', minimumFractionDigits: 2 }))
  }
  return partes.length ? partes.join(' · ') : null
}

/** "renova às 14:30" ou "renova sex., 09:00". */
export function renovacao(iso: string | null): string {
  if (!iso) return ''
  const data = new Date(iso)
  const mesmoDia = data.toDateString() === new Date().toDateString()
  const hora = data.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
  return mesmoDia ? `renova às ${hora}` : `renova ${data.toLocaleDateString('pt-BR', { weekday: 'short' })}, ${hora}`
}

/** "há 5 min", "ontem", "12/12": datas curtas para a linha do tempo. */
export function quando(iso: string): string {
  const data = new Date(iso)
  const segundos = Math.round((Date.now() - data.getTime()) / 1000)
  if (segundos < 45) return 'agora'
  const minutos = Math.round(segundos / 60)
  if (minutos < 60) return `há ${minutos} min`
  const horas = Math.round(minutos / 60)
  if (horas < 24) return `há ${horas} h`
  if (horas < 48) return 'ontem'
  return data.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })
}

/** Mensagem de erro do main sem o prefixo técnico do Electron. */
export function mensagemDeErro(erro: unknown): string {
  const texto = erro instanceof Error ? erro.message : String(erro)
  return texto.replace(/^Error invoking remote method '[^']+': (Error: )?/, '')
}
