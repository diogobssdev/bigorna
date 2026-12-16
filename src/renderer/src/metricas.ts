/** Formatos das métricas do Sprint (puro, sem IPC). */

const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']

/** "2025-12-15" → "15 dez". */
export function diaCurto(dia: string): string {
  const [, m, d] = dia.split('-').map(Number)
  return `${d} ${MESES[m - 1] ?? ''}`
}

/** Dia da semana de "AAAA-MM-DD", com a inicial (S, T, Q...). */
export function inicialDaSemana(dia: string): string {
  const [a, m, d] = dia.split('-').map(Number)
  return ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'][new Date(a, m - 1, d).getDay()]
}

/** Horas → "40 min", "5 h", "2 d 3 h". */
export function duracao(horas: number): string {
  if (horas < 1) return `${Math.max(1, Math.round(horas * 60))} min`
  if (horas < 24) return `${Math.round(horas)} h`
  const dias = Math.floor(horas / 24)
  const resto = Math.round(horas - dias * 24)
  return resto ? `${dias} d ${resto} h` : `${dias} d`
}

/** Posição de hoje no sprint, para o "dia 3 de 14". */
export function diaDoSprint(inicio: string, fim: string, hoje: string): { dia: number; total: number } {
  const ms = (dia: string): number => {
    const [a, m, d] = dia.split('-').map(Number)
    return new Date(a, m - 1, d).getTime()
  }
  const total = Math.round((ms(fim) - ms(inicio)) / 86_400_000) + 1
  const dia = Math.round((ms(hoje) - ms(inicio)) / 86_400_000) + 1
  return { dia: Math.min(Math.max(dia, 0), total + 1), total }
}

export const pct = (fracao: number): string => `${Math.round(fracao * 100)}%`
