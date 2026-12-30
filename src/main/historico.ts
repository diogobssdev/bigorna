import { isAbsolute } from 'node:path'
import { PERFIL_PADRAO, type ConversaAntiga } from '../shared/api'
import { banco } from './banco'
import { ErroKanban, agora, mudancas } from './kanban'

/**
 * Histórico das conversas do Claude Code abertas pela Bigorna. Guarda só o
 * necessário para retomar (id da sessão, pasta, card, perfil) e o primeiro
 * pedido como título. A conversa em si continua com o Claude Code: retomar é
 * `claude --resume <id>` na mesma pasta e com o mesmo perfil.
 */

const MAX_TITULO = 160
const MAX_LISTA = 200
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

const avisar = (): boolean => mudancas.emit('historico')

/** Terminal → conversa rodando nele agora. */
const abertas = new Map<number, string>()

export function idDeConversa(valor: unknown): string | null {
  return typeof valor === 'string' && UUID.test(valor) ? valor.toLowerCase() : null
}

interface Registro {
  terminalId: number
  sessaoId: unknown
  pasta: unknown
  cardId: string | null
  perfilId: string | null
  /** Pedido do dev, quando o evento é o envio de um prompt. */
  pedido?: unknown
  custoUsd?: number | null
}

function tituloDe(valor: unknown): string {
  if (typeof valor !== 'string') return ''
  const limpo = valor.replace(/\s+/g, ' ').trim()
  return limpo.length > MAX_TITULO ? `${limpo.slice(0, MAX_TITULO)}…` : limpo
}

/** Chamado a cada hook com session_id: cria a linha na primeira vez e atualiza depois. */
export function registrarConversa(r: Registro): void {
  const id = idDeConversa(r.sessaoId)
  if (!id || typeof r.pasta !== 'string' || !isAbsolute(r.pasta) || r.pasta.length > 1000) return
  const mudouAberta = abertas.get(r.terminalId) !== id
  abertas.set(r.terminalId, id)

  const titulo = tituloDe(r.pedido)
  const instante = agora()
  const db = banco()
  const existe = db.prepare('SELECT titulo FROM conversas WHERE id = ?').get(id) as { titulo: string } | undefined
  if (!existe) {
    // Sem pedido ainda (só abriu): não vale entrar no histórico.
    if (!titulo) {
      if (mudouAberta) avisar()
      return
    }
    db.prepare(
      'INSERT INTO conversas (id, titulo, card_id, perfil_id, pasta, iniciada_em, atualizada_em, custo_usd) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
    ).run(id, titulo, r.cardId, r.perfilId, r.pasta, instante, instante, r.custoUsd ?? null)
  } else {
    db.prepare(
      `UPDATE conversas SET atualizada_em = ?, custo_usd = COALESCE(?, custo_usd),
       card_id = COALESCE(?, card_id), titulo = CASE WHEN titulo = '' THEN ? ELSE titulo END WHERE id = ?`
    ).run(instante, r.custoUsd ?? null, r.cardId, titulo, id)
  }
  avisar()
}

/** O Claude Code saiu (ou o shell fechou): a conversa deixa de estar aberta. */
export function conversaFechou(terminalId: number): void {
  if (abertas.delete(terminalId)) avisar()
}

interface Linha {
  id: string
  titulo: string
  card_id: string | null
  perfil_id: string | null
  perfil_nome: string | null
  pasta: string
  iniciada_em: string
  atualizada_em: string
  custo_usd: number | null
}

export function listarConversas(): ConversaAntiga[] {
  const emUso = new Set(abertas.values())
  const linhas = banco()
    .prepare(
      `SELECT c.id, c.titulo, c.card_id, c.perfil_id, p.nome AS perfil_nome, c.pasta, c.iniciada_em, c.atualizada_em, c.custo_usd
       FROM conversas c LEFT JOIN perfis p ON p.id = c.perfil_id
       ORDER BY c.atualizada_em DESC LIMIT ?`
    )
    .all(MAX_LISTA) as unknown as Linha[]
  return linhas.map((l) => ({
    id: l.id,
    titulo: l.titulo,
    cardId: l.card_id,
    perfilId: l.perfil_id,
    perfil: l.perfil_nome ?? PERFIL_PADRAO,
    pasta: l.pasta,
    iniciadaEm: l.iniciada_em,
    atualizadaEm: l.atualizada_em,
    custoUsd: l.custo_usd,
    aberta: emUso.has(l.id)
  }))
}

export function lerConversa(valor: unknown): { id: string; cardId: string | null; perfilId: string | null; pasta: string } {
  const id = idDeConversa(valor)
  const linha = id
    ? (banco().prepare('SELECT id, card_id, perfil_id, pasta FROM conversas WHERE id = ?').get(id) as
        | Pick<Linha, 'id' | 'card_id' | 'perfil_id' | 'pasta'>
        | undefined)
    : undefined
  if (!linha) throw new ErroKanban('Conversa não encontrada no histórico')
  return { id: linha.id, cardId: linha.card_id, perfilId: linha.perfil_id, pasta: linha.pasta }
}

/** Card em que uma conversa já conhecida estava, para quem retoma sem passar pelo app. */
export function lerConversaDoCard(valor: unknown): string | null {
  const id = idDeConversa(valor)
  if (!id) return null
  const linha = banco().prepare('SELECT card_id FROM conversas WHERE id = ?').get(id) as { card_id: string | null } | undefined
  return linha?.card_id ?? null
}

export function esquecerConversa(valor: unknown): void {
  const id = idDeConversa(valor)
  if (!id) throw new ErroKanban('Conversa inválida')
  banco().prepare('DELETE FROM conversas WHERE id = ?').run(id)
  avisar()
}
