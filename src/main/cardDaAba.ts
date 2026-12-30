import type { Card } from '../shared/api'
import { mascarar } from '../shared/evals'
import { lerConversaDoCard } from './historico'
import { dadosDoTerminal, trocarCardDoTerminal } from './ia'
import { criarCard, editarCard, lerCard } from './kanban'
import { projetoDaAba, trocarCardDaTarefa } from './revisao'

/**
 * Todo pedido mandado ao Claude Code numa aba da Bigorna tem um card. Quem
 * garante é o main, no hook do pedido, e não a boa vontade da IA: sem card na
 * aba, um nasce ali mesmo. O que o main não sabe julgar (se o pedido continua a
 * tarefa ou começa outra) vai como aviso para a IA, que tem as ferramentas.
 */

const MAX_TITULO = 90

const MIUDEZAS = new Set(
  ('sim s ok okay oi ola opa bom boa dia tarde noite beleza blz certo perfeito show top valeu vlw obrigado obrigada nao n ' +
    'pode podes poder mandar manda ver bala continua continue continuar segue seguir siga vai faz faca fazer isso mesmo quero ' +
    'por favor pfv yes no go ahead thanks a b c 1 2 3 4').split(' ')
)

/** "sim", "pode mandar", "ok, segue": resposta ao que a IA perguntou, não tarefa. */
export function ehContinuacao(pedido: string): boolean {
  const palavras = pedido
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
  return palavras.length <= 6 && palavras.every((p) => MIUDEZAS.has(p))
}

/** A primeira linha com conteúdo, cortada numa palavra. A IA melhora depois com editar_card. */
export function tituloDoPedido(pedido: string): string {
  const linha = pedido.split('\n').map((l) => l.replace(/\s+/g, ' ').trim()).find(Boolean) ?? ''
  if (linha.length <= MAX_TITULO) return linha
  return `${linha.slice(0, MAX_TITULO).replace(/\s+\S*$/, '')}…`
}

/** Liga a aba ao card. Card de outro projeto não serve: a pasta da aba é outra. */
export function assumirCard(terminalId: number, cardId: string): boolean {
  const card = lerCard(cardId)?.card
  if (!card || !dadosDoTerminal(terminalId)) return false
  const projetoId = projetoDaAba(terminalId)
  if (card.projetoId && projetoId && card.projetoId !== projetoId) return false
  if (!card.projetoId && projetoId) editarCard(cardId, { projetoId }, 'sistema')
  trocarCardDoTerminal(terminalId, cardId)
  trocarCardDaTarefa(terminalId, cardId)
  return true
}

const pedidosDeBot = new Set<number>()

/** O próximo pedido desta aba vem de uma automação, não da pessoa: não abre card. */
export function pedidoVemDeBot(terminalId: number): void {
  pedidosDeBot.add(terminalId)
}

export function esquecerCardDaAba(terminalId: number): void {
  pedidosDeBot.delete(terminalId)
}

function cardCitado(pedido: string): Card | null {
  for (const [id] of pedido.toUpperCase().matchAll(/\bCARD-\d{1,9}\b/g)) {
    const card = lerCard(id)?.card
    if (card && card.coluna !== 'Feito') return card
  }
  return null
}

const COMO_MANTER =
  'Mantenha o card em dia pelo MCP bigorna: registrar_progresso nos marcos e, ao terminar, atualizar_passagem e mover_card para "Em revisão".'

const avisoDoCard = (card: Card): string =>
  `Esta aba está no ${card.id} ("${card.titulo}", em "${card.coluna}"). ` +
  'Se este pedido continua essa tarefa, siga nele (se saiu de "Em progresso", volte com mover_card). ' +
  `Se é outra tarefa, antes de começar crie um card com criar_card e comecar: true. ${COMO_MANTER}`

/** Chamado a cada pedido. Devolve o que a IA precisa saber sobre o card, ou null. */
export function cardDoPedido(terminalId: number, carga: unknown): string | null {
  const aba = dadosDoTerminal(terminalId)
  if (!aba || typeof carga !== 'object' || carga === null) return null
  const { prompt, session_id: sessaoId } = carga as Record<string, unknown>
  // Laudo de subagente chega como pedido, mas ninguém digitou aquilo.
  if (typeof prompt !== 'string' || !prompt.trim() || /^\s*<(agent-message|task-notification)\b/.test(prompt)) return null
  const deBot = pedidosDeBot.delete(terminalId)

  let atual = aba.cardId ? (lerCard(aba.cardId)?.card ?? null) : null
  if (!atual) {
    // Conversa retomada à mão (claude --resume) volta ao card em que estava.
    const anterior = lerConversaDoCard(sessaoId)
    if (anterior && assumirCard(terminalId, anterior)) atual = lerCard(anterior)?.card ?? null
  }
  const continua = ehContinuacao(prompt)
  if (atual && (atual.coluna !== 'Feito' || continua || prompt.toUpperCase().includes(atual.id))) return avisoDoCard(atual)

  const citado = cardCitado(prompt)
  if (citado && assumirCard(terminalId, citado.id)) return avisoDoCard(lerCard(citado.id)?.card ?? citado)
  if (deBot || continua) return null

  const texto = mascarar(prompt.trim().slice(0, 15_000))
  const novo = criarCard(
    { titulo: tituloDoPedido(texto), descricao: texto, coluna: 'Em progresso', tamanho: 'P', projetoId: projetoDaAba(terminalId) },
    'sistema'
  )
  assumirCard(terminalId, novo.id)
  return (
    `A Bigorna abriu o ${novo.id} em "Em progresso" para este pedido; não crie outro para ele. ` +
    'O título é o texto cru: troque com editar_card por um título curto, com critérios de aceite e o tamanho certo. ' +
    `Se já existe um card para isto, mova o existente para "Em progresso" e avise a pessoa que o ${novo.id} sobrou. ${COMO_MANTER}`
  )
}
