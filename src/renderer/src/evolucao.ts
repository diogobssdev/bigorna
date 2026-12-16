/** Níveis da oficina e contas da trilha de evolução (puro, sem IPC). */

/** Níveis da oficina: um jeito de ver o caminho, não um título de cargo. */
export const NIVEIS = [
  { nome: 'Aprendiz', desde: 0 },
  { nome: 'Ferreiro', desde: 100 },
  { nome: 'Artesão', desde: 400 },
  { nome: 'Mestre ferreiro', desde: 1000 }
] as const

export interface Nivel {
  nome: string
  indice: number
  proximo: { nome: string; desde: number } | null
  progresso: number
}

export function nivelDe(xp: number): Nivel {
  const indice = Math.max(NIVEIS.findLastIndex((n) => xp >= n.desde), 0)
  const atual = NIVEIS[indice]
  const proximo = NIVEIS[indice + 1] ?? null
  const progresso = proximo ? (xp - atual.desde) / (proximo.desde - atual.desde) : 1
  return { nome: atual.nome, indice, proximo, progresso }
}

/** "2026-12-15T..." → "15 dez". */
export function dataCurta(iso: string): string {
  const d = new Date(iso)
  const meses = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']
  return `${d.getDate()} ${meses[d.getMonth()]}`
}
