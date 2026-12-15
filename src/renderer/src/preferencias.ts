import { useEffect, useState } from 'react'

/**
 * Preferências só de aparência e ritmo: ficam no localStorage do próprio app,
 * porque o main não precisa delas. Nada aqui muda o que a IA pode fazer.
 */

export const FONTES_TERMINAL = ['JetBrains Mono', 'Cascadia Code', 'Consolas'] as const
export type FonteTerminal = (typeof FONTES_TERMINAL)[number]

export interface Preferencias {
  /** Faíscas ao forjar um card. O prefers-reduced-motion do Windows desliga de qualquer jeito. */
  faiscas: boolean
  fonteTerminal: FonteTerminal
  /** O renderizador DOM do xterm deixa o Chromium desenhar ligaduras; aqui só se liga ou desliga. */
  ligaduras: boolean
  tamanhoTerminal: number
  focoMin: number
  pausaMin: number
}

export const LIMITES_PREFERENCIAS = {
  tamanhoTerminal: [11, 20],
  focoMin: [10, 90],
  pausaMin: [1, 30]
} as const

const PADRAO: Preferencias = {
  faiscas: true,
  fonteTerminal: 'JetBrains Mono',
  ligaduras: true,
  tamanhoTerminal: 13.5,
  focoMin: 25,
  pausaMin: 5
}

const CHAVE = 'bigorna:preferencias'
const EVENTO = 'bigorna:preferencias-mudaram'

function numero(valor: unknown, [min, max]: readonly [number, number], padrao: number): number {
  return typeof valor === 'number' && Number.isFinite(valor) ? Math.min(max, Math.max(min, valor)) : padrao
}

/** Valor estranho no armazenamento volta ao padrão, campo a campo. */
export function lerPreferencias(): Preferencias {
  let salvo: Record<string, unknown> = {}
  try {
    const lido: unknown = JSON.parse(localStorage.getItem(CHAVE) ?? '{}')
    if (typeof lido === 'object' && lido !== null) salvo = lido as Record<string, unknown>
  } catch {
    // Corrompido: segue com o padrão.
  }
  return {
    faiscas: typeof salvo.faiscas === 'boolean' ? salvo.faiscas : PADRAO.faiscas,
    fonteTerminal: (FONTES_TERMINAL as readonly unknown[]).includes(salvo.fonteTerminal)
      ? (salvo.fonteTerminal as FonteTerminal)
      : PADRAO.fonteTerminal,
    ligaduras: typeof salvo.ligaduras === 'boolean' ? salvo.ligaduras : PADRAO.ligaduras,
    tamanhoTerminal: numero(salvo.tamanhoTerminal, LIMITES_PREFERENCIAS.tamanhoTerminal, PADRAO.tamanhoTerminal),
    focoMin: Math.round(numero(salvo.focoMin, LIMITES_PREFERENCIAS.focoMin, PADRAO.focoMin)),
    pausaMin: Math.round(numero(salvo.pausaMin, LIMITES_PREFERENCIAS.pausaMin, PADRAO.pausaMin))
  }
}

export function salvarPreferencias(mudanca: Partial<Preferencias>): void {
  localStorage.setItem(CHAVE, JSON.stringify({ ...lerPreferencias(), ...mudanca }))
  window.dispatchEvent(new Event(EVENTO))
}

export function usePreferencias(): Preferencias {
  const [preferencias, setPreferencias] = useState(lerPreferencias)
  useEffect(() => {
    const recarregar = (): void => setPreferencias(lerPreferencias())
    window.addEventListener(EVENTO, recarregar)
    return () => window.removeEventListener(EVENTO, recarregar)
  }, [])
  return preferencias
}

/** A fonte escolhida primeiro; JetBrains Mono (embutida) segura se ela não estiver instalada. */
export function familiaTerminal(fonte: FonteTerminal, padrao: string): string {
  return fonte === 'JetBrains Mono' ? padrao : `"${fonte}", ${padrao}`
}
