import { EventEmitter } from 'node:events'
import { isAbsolute, relative } from 'node:path'
import type { EstadoIa, SessaoIa } from '../shared/api'
import { registrarEventoExterno } from './kanban'

/**
 * Status das sessões do Claude Code abertas pela Bigorna, alimentado pelos
 * hooks dele. Este módulo é o único que conhece o formato dos hooks: se o
 * Claude Code mudar, a mudança fica aqui.
 */

export const mudancasIa = new EventEmitter()

/** Terminal → card, registrado pelo main ao abrir cada shell. */
const terminais = new Map<number, string | null>()
const sessoes = new Map<number, SessaoIa>()

function avisar(): void {
  mudancasIa.emit('sessoes', listarSessoes())
}

export function listarSessoes(): SessaoIa[] {
  return [...sessoes.values()]
}

export function registrarTerminalIa(terminalId: number, cardId: string | null): void {
  terminais.set(terminalId, cardId)
}

/** O shell fechou: o Claude Code que rodava nele também. */
export function esquecerTerminalIa(terminalId: number): void {
  terminais.delete(terminalId)
  if (sessoes.delete(terminalId)) avisar()
}

function mudarEstado(terminalId: number, estado: EstadoIa): void {
  const atual = sessoes.get(terminalId)
  if (atual?.estado === estado) return
  sessoes.set(terminalId, {
    terminalId,
    cardId: terminais.get(terminalId) ?? null,
    estado,
    desde: new Date().toISOString()
  })
  avisar()
}

function textoDe(valor: unknown, max = 500): string {
  if (typeof valor !== 'string') return ''
  const limpo = valor.replace(/\s+/g, ' ').trim()
  return limpo.length > max ? `${limpo.slice(0, max)}…` : limpo
}

function caminhoAmigavel(arquivo: string, pasta: unknown): string {
  if (typeof pasta === 'string' && isAbsolute(arquivo)) {
    const rel = relative(pasta, arquivo)
    if (rel && !rel.startsWith('..') && !isAbsolute(rel)) return rel
  }
  return arquivo
}

const FERRAMENTAS_DE_ARQUIVO = new Set(['Edit', 'Write', 'MultiEdit', 'NotebookEdit'])

/** Log no card do que a IA fez: comandos rodados e arquivos alterados. */
function registrarNoCard(cardId: string, carga: Record<string, unknown>): void {
  const ferramenta = carga.tool_name
  const entrada = (typeof carga.tool_input === 'object' && carga.tool_input !== null ? carga.tool_input : {}) as Record<
    string,
    unknown
  >
  if (ferramenta === 'Bash' || ferramenta === 'PowerShell') {
    const comando = textoDe(entrada.command)
    if (comando) registrarEventoExterno(cardId, 'comando', 'ia', comando)
    return
  }
  if (typeof ferramenta === 'string' && FERRAMENTAS_DE_ARQUIVO.has(ferramenta)) {
    const arquivo = textoDe(entrada.file_path ?? entrada.notebook_path, 1000)
    if (arquivo) registrarEventoExterno(cardId, 'arquivo', 'ia', caminhoAmigavel(arquivo, carga.cwd))
  }
}

/**
 * Recebe um hook. Nunca devolve decisão: a Bigorna só observa, quem aprova
 * ou nega é o próprio Claude Code com quem está usando.
 */
export function receberHook(terminalId: number, carga: unknown): void {
  if (!terminais.has(terminalId)) return
  if (typeof carga !== 'object' || carga === null) return
  const dados = carga as Record<string, unknown>
  const cardId = terminais.get(terminalId) ?? null

  switch (dados.hook_event_name) {
    case 'SessionStart':
      mudarEstado(terminalId, 'esperando')
      break
    case 'UserPromptSubmit':
    case 'PreToolUse':
      mudarEstado(terminalId, 'trabalhando')
      break
    case 'PostToolUse':
      mudarEstado(terminalId, 'trabalhando')
      if (cardId) registrarNoCard(cardId, dados)
      break
    case 'Notification':
      mudarEstado(terminalId, 'esperando')
      break
    case 'Stop':
      mudarEstado(terminalId, 'terminou')
      break
    case 'SessionEnd':
      if (sessoes.delete(terminalId)) avisar()
      if (cardId) registrarEventoExterno(cardId, 'sessao', 'sistema', 'Sessão do Claude Code encerrada')
      break
    default:
      break
  }
}
