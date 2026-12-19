/**
 * Ranks da bigorna da Home: a aparência muda com o XP. Para ajustar as faixas,
 * mude só `desde` (XP a partir do qual o rank vale). As cores de cada skin
 * ficam em styles/skins.css, em [data-skin='<id>'].
 */

export const RANKS = [
  { id: 'ferro', nome: 'Ferro', desde: 0 },
  { id: 'prata', nome: 'Prata', desde: 250 },
  { id: 'ouro', nome: 'Ouro', desde: 750 },
  { id: 'diamante', nome: 'Diamante', desde: 1500 },
  { id: 'esmeralda', nome: 'Esmeralda', desde: 3000 }
] as const

export type IdRank = (typeof RANKS)[number]['id']
export type Rank = (typeof RANKS)[number]

/** "auto" segue o rank; um id fixa uma skin já desbloqueada. */
export type EscolhaSkin = 'auto' | IdRank

export function ehIdRank(valor: unknown): valor is IdRank {
  return RANKS.some((r) => r.id === valor)
}

export function indiceDoRank(xp: number): number {
  const xpValido = Number.isFinite(xp) ? xp : 0
  return Math.max(RANKS.findLastIndex((r) => xpValido >= r.desde), 0)
}

export function rankDe(xp: number): Rank {
  return RANKS[indiceDoRank(xp)]
}

export function proximoRank(xp: number): Rank | null {
  return RANKS[indiceDoRank(xp) + 1] ?? null
}

export function desbloqueadas(xp: number): Rank[] {
  return RANKS.slice(0, indiceDoRank(xp) + 1)
}

/** A skin que aparece: a escolhida, se já foi desbloqueada; senão a do rank. */
export function skinEfetiva(escolha: EscolhaSkin, xp: number): IdRank {
  if (escolha !== 'auto' && desbloqueadas(xp).some((r) => r.id === escolha)) return escolha
  return rankDe(xp).id
}

/**
 * Rank novo desde a última vez que a Home mostrou? Na primeira vez (nada
 * visto) não comemora: quem atualiza a Bigorna já com XP não ganha festa de mentira.
 */
export function subiuDeRank(vistoAntes: IdRank | null, xp: number): Rank | null {
  if (vistoAntes === null) return null
  const atual = indiceDoRank(xp)
  const antes = RANKS.findIndex((r) => r.id === vistoAntes)
  return atual > antes ? RANKS[atual] : null
}
