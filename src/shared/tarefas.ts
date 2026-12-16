import type { Card, Coluna } from './api'

/**
 * O recado do bot "tarefas do dia", montado igual no main (que manda) e no
 * renderer (que mostra a prévia). Puro: só lê a lista de cards.
 */

export interface RecadoTarefas {
  /** Uma linha, para o título da notificação. */
  resumo: string
  /** Texto completo, com os cards de cada coluna. */
  texto: string
  vazio: boolean
}

const ORDEM: { coluna: Coluna; rotulo: string }[] = [
  { coluna: 'Em progresso', rotulo: 'em progresso' },
  { coluna: 'Em revisão', rotulo: 'em revisão' },
  { coluna: 'A fazer', rotulo: 'a fazer' }
]

/** Quantos cards de cada coluna o texto lista pelo nome. */
const POR_COLUNA = 5

export function recadoDasTarefas(cards: Card[], projetoId: string | null): RecadoTarefas {
  const doEscopo = projetoId ? cards.filter((c) => c.projetoId === projetoId) : cards
  const grupos = ORDEM.map((o) => ({ ...o, cards: doEscopo.filter((c) => c.coluna === o.coluna) })).filter((g) => g.cards.length > 0)
  if (grupos.length === 0) {
    return { resumo: 'Nenhuma tarefa aberta no Sprint', texto: 'Quadro limpo: nada em andamento nem a fazer.', vazio: true }
  }
  const resumo = grupos.map((g) => `${g.cards.length} ${g.rotulo}`).join(', ')
  const linhas = grupos.map((g) => {
    const nomes = g.cards.slice(0, POR_COLUNA).map((c) => `${c.id} ${c.titulo}`)
    const resto = g.cards.length > POR_COLUNA ? ` e mais ${g.cards.length - POR_COLUNA}` : ''
    return `${g.coluna}: ${nomes.join('; ')}${resto}.`
  })
  return { resumo: resumo.charAt(0).toUpperCase() + resumo.slice(1), texto: linhas.join('\n'), vazio: false }
}
