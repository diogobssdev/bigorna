import type { Evidencia, ResumoEvolucao, Tamanho } from '../shared/api'
import { banco } from './banco'

/**
 * Trilha de evolução a partir dos cards forjados. O peso vem da
 * complexidade, não da quantidade: dez tarefas triviais valem menos que
 * uma difícil.
 */
export const XP_POR_TAMANHO: Record<Tamanho, number> = { P: 10, M: 25, G: 60 }

const SEMANA_MS = 7 * 24 * 60 * 60 * 1000
const SEMANAS = 8

interface Linha {
  id: string
  titulo: string
  stack: string
  tamanho: Tamanho
  criterios: string
  concluido_em: string
  subtarefas: number
  sessoes: number
  progressos: number
}

export function resumoEvolucao(): ResumoEvolucao {
  const linhas = banco()
    .prepare(
      `SELECT c.id, c.titulo, c.stack, c.tamanho, c.criterios, c.concluido_em,
         (SELECT COUNT(*) FROM subtarefas s WHERE s.card_id = c.id) AS subtarefas,
         (SELECT COUNT(*) FROM eventos e WHERE e.card_id = c.id AND e.tipo = 'sessao') AS sessoes,
         (SELECT COUNT(*) FROM eventos e WHERE e.card_id = c.id AND e.tipo = 'progresso') AS progressos
       FROM cards c
       WHERE c.coluna = 'Feito' AND c.concluido_em IS NOT NULL
       ORDER BY c.concluido_em DESC`
    )
    .all() as unknown as Linha[]

  const evidencias: Evidencia[] = linhas.map((l) => {
    let stack: string[] = []
    try {
      const lido: unknown = JSON.parse(l.stack)
      if (Array.isArray(lido)) stack = lido.filter((s): s is string => typeof s === 'string')
    } catch {
      // Stack ilegível conta como vazia.
    }
    return {
      cardId: l.id,
      titulo: l.titulo,
      stack,
      tamanho: l.tamanho,
      xp: XP_POR_TAMANHO[l.tamanho] ?? XP_POR_TAMANHO.M,
      concluidoEm: l.concluido_em,
      comCriterios: l.criterios.trim().length > 0,
      comPlano: l.subtarefas > 0,
      comIa: l.sessoes > 0,
      comProgresso: l.progressos > 0
    }
  })

  const porStack = new Map<string, { xp: number; cards: number }>()
  for (const e of evidencias) {
    for (const item of e.stack.length ? e.stack : ['Sem stack']) {
      const atual = porStack.get(item) ?? { xp: 0, cards: 0 }
      porStack.set(item, { xp: atual.xp + e.xp, cards: atual.cards + 1 })
    }
  }

  const agora = Date.now()
  const semanas = Array.from({ length: SEMANAS }, () => 0)
  for (const e of evidencias) {
    const atras = Math.floor((agora - new Date(e.concluidoEm).getTime()) / SEMANA_MS)
    if (atras >= 0 && atras < SEMANAS) semanas[SEMANAS - 1 - atras] += 1
  }

  return {
    xpTotal: evidencias.reduce((soma, e) => soma + e.xp, 0),
    porStack: [...porStack.entries()]
      .map(([stack, v]) => ({ stack, ...v }))
      .sort((a, b) => b.xp - a.xp),
    semanas,
    evidencias: evidencias.slice(0, 30)
  }
}
