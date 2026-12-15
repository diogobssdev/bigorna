import type { Card, Coluna, CommitDoDia, DiaDeTrabalho, EventoComCard } from '../../shared/api'

/**
 * Diário de bordo: resumo do dia por card e o rascunho da daily.
 * Tudo puro, a partir do que o main leu do banco e do git.
 */

const doisDigitos = (n: number): string => String(n).padStart(2, '0')

/** AAAA-MM-DD no fuso desta máquina (toISOString daria a data em UTC). */
export function dataLocal(momento = new Date()): string {
  return `${momento.getFullYear()}-${doisDigitos(momento.getMonth() + 1)}-${doisDigitos(momento.getDate())}`
}

function paraDate(data: string): Date {
  const [ano, mes, dia] = data.split('-').map(Number)
  return new Date(ano, mes - 1, dia)
}

export function somarDias(data: string, dias: number): string {
  const d = paraDate(data)
  d.setDate(d.getDate() + dias)
  return dataLocal(d)
}

/** "hoje", "ontem" ou "seg., 14/12". */
export function rotuloDia(data: string, hoje = dataLocal()): string {
  if (data === hoje) return 'hoje'
  if (data === somarDias(hoje, -1)) return 'ontem'
  return paraDate(data).toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit' })
}

export interface CardDoDia {
  id: string
  titulo: string
  coluna: Coluna
  /** Para onde o card foi no último movimento do dia, se houve. */
  movidoPara: Coluna | null
  /** Criado neste dia. */
  criado: boolean
  subtarefasFeitas: number
  comandos: number
  arquivos: number
  /** Comentários e progresso do dia, o que dá contexto ao resumo. */
  mensagens: EventoComCard[]
}

/** "Movido para Em revisão (de Em progresso)" ou "Forjado (de Em revisão)". */
function destinoDoMovimento(texto: string): Coluna | null {
  if (texto.startsWith('Forjado')) return 'Feito'
  const lido = /^Movido para (A fazer|Em progresso|Em revisão)/.exec(texto)
  return lido ? (lido[1] as Coluna) : null
}

/** Um item por card mexido no dia, na ordem em que foram mexidos. */
export function cardsDoDia(eventos: EventoComCard[]): CardDoDia[] {
  const porCard = new Map<string, CardDoDia>()
  for (const evento of eventos) {
    let item = porCard.get(evento.cardId)
    if (!item) {
      item = {
        id: evento.cardId,
        titulo: evento.tituloCard,
        coluna: evento.colunaCard,
        movidoPara: null,
        criado: false,
        subtarefasFeitas: 0,
        comandos: 0,
        arquivos: 0,
        mensagens: []
      }
      porCard.set(evento.cardId, item)
    }
    if (evento.tipo === 'criado') item.criado = true
    else if (evento.tipo === 'movido') item.movidoPara = destinoDoMovimento(evento.texto) ?? item.movidoPara
    else if (evento.tipo === 'subtarefa' && evento.texto.startsWith('Subtarefa concluída')) item.subtarefasFeitas++
    else if (evento.tipo === 'comando') item.comandos++
    else if (evento.tipo === 'arquivo') item.arquivos++
    else if (evento.tipo === 'comentario' || evento.tipo === 'progresso') item.mensagens.push(evento)
  }
  return [...porCard.values()]
}

const SITUACAO: Record<Coluna, string> = {
  'A fazer': 'voltou para A fazer',
  'Em progresso': 'em andamento',
  'Em revisão': 'em revisão',
  Feito: 'forjado'
}

export function plural(n: number, um: string, varios: string): string {
  return `${n} ${n === 1 ? um : varios}`
}

function linhaDoCard(card: CardDoDia): string {
  const coluna = card.movidoPara ?? card.coluna
  const situacao = card.movidoPara || coluna !== 'A fazer' ? SITUACAO[coluna] : card.criado ? 'card criado' : 'mexi no card'
  const extra = card.subtarefasFeitas ? `, ${plural(card.subtarefasFeitas, 'subtarefa concluída', 'subtarefas concluídas')}` : ''
  return `- ${card.id} ${card.titulo}: ${situacao}${extra}`
}

function linhasDosCommits(commits: CommitDoDia[]): string[] {
  const porProjeto = new Map<string, string[]>()
  for (const c of commits) porProjeto.set(c.projeto, [...(porProjeto.get(c.projeto) ?? []), c.assunto])
  return [...porProjeto].map(([projeto, assuntos]) => {
    const mostrados = assuntos.slice(0, 3).join('; ')
    const resto = assuntos.length > 3 ? ` (+${assuntos.length - 3})` : ''
    return `- ${plural(assuntos.length, 'commit', 'commits')} em ${projeto}: ${mostrados}${resto}`
  })
}

/**
 * Rascunho no formato de daily (fiz, vou fazer, impedimentos). O "vou fazer"
 * sai do quadro de agora: o que está em progresso e o que espera revisão.
 */
export function rascunhoDaily(dia: DiaDeTrabalho, cardsAgora: Card[], hoje = dataLocal()): string {
  const quando = dia.data === hoje ? 'hoje' : rotuloDia(dia.data, hoje) === 'ontem' ? 'ontem' : `em ${rotuloDia(dia.data, hoje)}`
  const feitos = [...cardsDoDia(dia.eventos).map(linhaDoCard), ...linhasDosCommits(dia.commits)]

  const emProgresso = cardsAgora.filter((c) => c.coluna === 'Em progresso')
  const emRevisao = cardsAgora.filter((c) => c.coluna === 'Em revisão')
  const proximos = [
    ...emProgresso.map((c) => `- Seguir com ${c.id} ${c.titulo}`),
    ...emRevisao.map((c) => `- Revisar ${c.id} ${c.titulo}`)
  ]
  if (proximos.length === 0) {
    const fila = cardsAgora.find((c) => c.coluna === 'A fazer')
    proximos.push(fila ? `- Puxar ${fila.id} ${fila.titulo}` : '- Escolher o próximo card')
  }

  return [
    `O que fiz ${quando}:`,
    ...(feitos.length ? feitos : ['- (nada registrado nos cards)']),
    '',
    dia.data === hoje ? 'O que vem a seguir:' : 'O que vou fazer hoje:',
    ...proximos,
    '',
    'Impedimentos:',
    '- Nenhum',
    ''
  ].join('\n')
}
