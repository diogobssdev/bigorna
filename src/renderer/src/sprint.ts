import { TODOS_OS_PROJETOS, type Card, type RecorteSprint } from '../../shared/api'

/** Contas do quadro por projeto (puro, sem IPC). */

export function noRecorte(card: Card, recorte: RecorteSprint): boolean {
  return recorte === TODOS_OS_PROJETOS || card.projetoId === recorte
}

/**
 * O main ordena a coluna inteira, com os cards de todos os projetos. Aqui a
 * posição escolhida na lista filtrada vira a posição na coluna inteira: logo
 * antes do card que está ali, ou logo depois do último à vista.
 */
export function posicaoNaColuna(daColuna: Card[], visiveis: Card[], movido: string, indice: number): number {
  const todos = daColuna.filter((c) => c.id !== movido)
  const vistos = visiveis.filter((c) => c.id !== movido)
  const naFrente = vistos[indice]
  if (naFrente) return todos.findIndex((c) => c.id === naFrente.id)
  const ultimo = vistos.at(-1)
  return ultimo ? todos.findIndex((c) => c.id === ultimo.id) + 1 : todos.length
}
