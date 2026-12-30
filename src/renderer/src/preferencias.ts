import { useEffect, useState } from 'react'

/**
 * Preferências de aparência, ritmo e atualização: ficam no localStorage do
 * próprio app, porque o main não precisa delas (é o renderer que pede para
 * procurar versão nova). Nada aqui muda o que a IA pode fazer.
 */

export const FONTES_TERMINAL = ['JetBrains Mono', 'Cascadia Code', 'Consolas'] as const
import { ehIdRank, type EscolhaSkin } from '../../shared/ranks'
import { ID_PADRAO } from '../../shared/temas'
import { CONFIG_AVISOS_PADRAO, lerConfigAvisos, type ConfigAvisos } from '../../shared/notificacoes'
import { TEMAS_VISUAIS, aplicarTemaVisual, temaDoMomento } from './temas'

export type FonteTerminal = (typeof FONTES_TERMINAL)[number]

export const TEMAS = ['escuro', 'claro', 'sistema'] as const
export type Tema = (typeof TEMAS)[number]

export interface Preferencias {
  tema: Tema
  /** Material Mica do Windows 11 atrás da barra lateral. */
  mica: boolean
  /** Faíscas ao forjar um card. O prefers-reduced-motion do Windows desliga de qualquer jeito. */
  faiscas: boolean
  fonteTerminal: FonteTerminal
  /** O renderizador DOM do xterm deixa o Chromium desenhar ligaduras; aqui só se liga ou desliga. */
  ligaduras: boolean
  tamanhoTerminal: number
  focoMin: number
  pausaMin: number
  /** Procurar versão nova no GitHub ao abrir e de tempos em tempos. Só manda a versão atual. */
  procurarAtualizacao: boolean
  /** Abrir o painel de revisão sozinho quando a IA termina uma tarefa que mudou arquivos. */
  revisaoAutomatica: boolean
  /** Skin da bigorna da Home: "auto" segue o rank; um id fixa uma já desbloqueada. */
  skinBigorna: EscolhaSkin
  /** Temas de datas (Natal, Páscoa...) entram sozinhos pelo relógio do computador. */
  temasAutomaticos: boolean
  /** Tema visual fixo; "padrao" deixa as datas decidirem (se os automáticos estiverem ligados). */
  temaVisual: string
  /** Oficina 3D viva atrás das telas. Desligada (ou sem WebGL), a Home volta ao desenho de sempre. */
  oficina3d: boolean
  /** Notificações: o main recebe uma cópia (sincronizarAvisos) e decide com ela. */
  avisos: ConfigAvisos
}

export const LIMITES_PREFERENCIAS = {
  tamanhoTerminal: [11, 20],
  focoMin: [10, 90],
  pausaMin: [1, 30]
} as const

const PADRAO: Preferencias = {
  tema: 'escuro',
  mica: false,
  faiscas: true,
  fonteTerminal: 'JetBrains Mono',
  ligaduras: true,
  tamanhoTerminal: 13.5,
  focoMin: 25,
  pausaMin: 5,
  procurarAtualizacao: true,
  revisaoAutomatica: true,
  skinBigorna: 'auto',
  temasAutomaticos: true,
  temaVisual: ID_PADRAO,
  oficina3d: true,
  avisos: CONFIG_AVISOS_PADRAO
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
    tema: (TEMAS as readonly unknown[]).includes(salvo.tema) ? (salvo.tema as Tema) : PADRAO.tema,
    mica: typeof salvo.mica === 'boolean' ? salvo.mica : PADRAO.mica,
    faiscas: typeof salvo.faiscas === 'boolean' ? salvo.faiscas : PADRAO.faiscas,
    fonteTerminal: (FONTES_TERMINAL as readonly unknown[]).includes(salvo.fonteTerminal)
      ? (salvo.fonteTerminal as FonteTerminal)
      : PADRAO.fonteTerminal,
    ligaduras: typeof salvo.ligaduras === 'boolean' ? salvo.ligaduras : PADRAO.ligaduras,
    tamanhoTerminal: numero(salvo.tamanhoTerminal, LIMITES_PREFERENCIAS.tamanhoTerminal, PADRAO.tamanhoTerminal),
    focoMin: Math.round(numero(salvo.focoMin, LIMITES_PREFERENCIAS.focoMin, PADRAO.focoMin)),
    pausaMin: Math.round(numero(salvo.pausaMin, LIMITES_PREFERENCIAS.pausaMin, PADRAO.pausaMin)),
    procurarAtualizacao:
      typeof salvo.procurarAtualizacao === 'boolean' ? salvo.procurarAtualizacao : PADRAO.procurarAtualizacao,
    revisaoAutomatica: typeof salvo.revisaoAutomatica === 'boolean' ? salvo.revisaoAutomatica : PADRAO.revisaoAutomatica,
    skinBigorna: salvo.skinBigorna === 'auto' || ehIdRank(salvo.skinBigorna) ? salvo.skinBigorna : PADRAO.skinBigorna,
    temasAutomaticos: typeof salvo.temasAutomaticos === 'boolean' ? salvo.temasAutomaticos : PADRAO.temasAutomaticos,
    temaVisual: TEMAS_VISUAIS.some((t) => t.id === salvo.temaVisual) ? (salvo.temaVisual as string) : PADRAO.temaVisual,
    oficina3d: typeof salvo.oficina3d === 'boolean' ? salvo.oficina3d : PADRAO.oficina3d,
    avisos: lerConfigAvisos(salvo.avisos)
  }
}

export function salvarPreferencias(mudanca: Partial<Preferencias>): void {
  localStorage.setItem(CHAVE, JSON.stringify({ ...lerPreferencias(), ...mudanca }))
  if ('tema' in mudanca || 'mica' in mudanca || 'temasAutomaticos' in mudanca || 'temaVisual' in mudanca) aplicarAparencia()
  if ('avisos' in mudanca) sincronizarAvisos()
  window.dispatchEvent(new Event(EVENTO))
}

/** Manda ao main as preferências de notificação (ao abrir e a cada mudança). */
export function sincronizarAvisos(): void {
  void window.bigorna?.avisos.configurar(lerPreferencias().avisos).catch(() => undefined)
}

/* ───────────── tema ───────────── */

export const EVENTO_TEMA = 'bigorna:tema-mudou'
const escuroNoSistema = window.matchMedia('(prefers-color-scheme: dark)')

export function temaEfetivo(tema: Tema): 'escuro' | 'claro' {
  if (tema !== 'sistema') return tema
  return escuroNoSistema.matches ? 'escuro' : 'claro'
}

let micaAtiva = false
let temaVisualAplicado = ID_PADRAO

/** Se o main conseguiu ligar a Mica (só no Windows 11). */
export const micaLigada = (): boolean => micaAtiva

/**
 * Troca o atributo na hora, antes de qualquer efeito do React, para o
 * terminal já ler os tokens novos; depois pede ao main a barra de título
 * e a Mica combinando.
 */
/** Tema claro ou escuro e o tema visual nesta página (o pop-up de avisos usa sozinho). */
export function aplicarTemaNaPagina(): 'escuro' | 'claro' {
  const { tema, temasAutomaticos, temaVisual } = lerPreferencias()
  const efetivo = temaEfetivo(tema)
  document.documentElement.dataset.tema = efetivo
  const visual = temaDoMomento({ automaticos: temasAutomaticos, fixo: temaVisual })
  aplicarTemaVisual(visual, efetivo === 'escuro')
  temaVisualAplicado = visual?.id ?? ID_PADRAO
  return efetivo
}

export function aplicarAparencia(): void {
  const { mica } = lerPreferencias()
  const efetivo = aplicarTemaNaPagina()
  const raiz = document.documentElement
  window.dispatchEvent(new Event(EVENTO_TEMA))
  void window.bigorna
    ?.aparencia({ tema: efetivo, mica })
    .then((r) => {
      micaAtiva = r.mica
      if (r.mica) raiz.dataset.mica = ''
      else delete raiz.dataset.mica
      window.dispatchEvent(new Event(EVENTO))
    })
    .catch(() => undefined)
}

// A data virou com o app aberto (26 para 27 de dezembro, por exemplo): troca o tema sozinho.
window.setInterval(() => {
  const { temasAutomaticos, temaVisual } = lerPreferencias()
  if ((temaDoMomento({ automaticos: temasAutomaticos, fixo: temaVisual })?.id ?? ID_PADRAO) !== temaVisualAplicado) {
    aplicarAparencia()
    window.dispatchEvent(new Event(EVENTO))
  }
}, 10 * 60_000)

// Seguir o Windows: quando ele troca de claro para escuro, o app vai junto.
escuroNoSistema.addEventListener('change', () => {
  if (lerPreferencias().tema === 'sistema') aplicarAparencia()
})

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
