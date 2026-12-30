import { EventEmitter } from 'node:events'
import { isAbsolute, relative } from 'node:path'
import { PERFIL_PADRAO, type EstadoIa, type LimiteIa, type SessaoIa, type UsoDaConta, type UsoIa } from '../shared/api'
import { banco } from './banco'
import { conversaFechou, registrarConversa } from './historico'
import { comPerfil, registrarEventoExterno } from './kanban'
import { motivoDoErro, motivoDoNotification } from '../shared/notificacoes'

/**
 * Status das sessões do Claude Code abertas pela Bigorna, alimentado pelos
 * hooks dele. Este módulo é o único que conhece o formato dos hooks: se o
 * Claude Code mudar, a mudança fica aqui.
 */

export const mudancasIa = new EventEmitter()

/** Terminal → card e perfil de conta, registrados pelo main ao abrir cada shell. */
const terminais = new Map<number, string | null>()
/** Card com que a aba abriu: é para ele que ela volta quando a conversa acaba. */
const cardsDeOrigem = new Map<number, string | null>()
const perfis = new Map<number, string>()
const perfilIds = new Map<number, string | null>()
const sessoes = new Map<number, Omit<SessaoIa, 'uso'>>()
const usos = new Map<number, UsoIa>()

function avisar(): void {
  mudancasIa.emit('sessoes', listarSessoes())
}

export function listarSessoes(): SessaoIa[] {
  return [...sessoes.values()].map((s) => ({ ...s, uso: usos.get(s.terminalId) ?? null }))
}

/** Guarda a leitura da conta. Antes da primeira resposta os limites não vêm: aí vale a anterior. */
function guardarLimites(perfil: string, uso: UsoIa): void {
  if (!uso.limite5h && !uso.limite7d) return
  banco()
    .prepare(
      `INSERT INTO uso_contas (perfil, limites, em) VALUES (?, ?, ?)
       ON CONFLICT(perfil) DO UPDATE SET limites = excluded.limites, em = excluded.em`
    )
    .run(perfil, JSON.stringify({ limite5h: uso.limite5h, limite7d: uso.limite7d }), uso.em)
}

/** Só contas que ainda existem na Bigorna, da leitura mais recente à mais antiga. */
export function limitesPorConta(): UsoDaConta[] {
  const linhas = banco()
    .prepare('SELECT perfil, limites, em FROM uso_contas WHERE perfil = ? OR perfil IN (SELECT nome FROM perfis) ORDER BY em DESC')
    .all(PERFIL_PADRAO) as { perfil: string; limites: string; em: string }[]
  return linhas.map((l) => {
    const { limite5h, limite7d } = JSON.parse(l.limites) as Pick<UsoDaConta, 'limite5h' | 'limite7d'>
    return { perfil: l.perfil, limite5h, limite7d, em: l.em }
  })
}

/** O custo estimado fica no card quando a sessão acaba, para comparar tarefas depois. */
function registrarUsoFinal(terminalId: number): void {
  const uso = usos.get(terminalId)
  usos.delete(terminalId)
  const cardId = terminais.get(terminalId)
  if (!cardId || !uso || uso.custoUsd === null) return
  const partes = [`custo estimado US$ ${uso.custoUsd.toFixed(2).replace('.', ',')}`]
  if (uso.contextoPct !== null) partes.push(`contexto em ${Math.round(uso.contextoPct)}%`)
  if (uso.modelo) partes.push(uso.modelo)
  registrarEventoExterno(cardId, 'sessao', 'sistema', `Uso da sessão: ${partes.join(' · ')}`)
}

export function registrarTerminalIa(terminalId: number, cardId: string | null, perfil: string, perfilId: string | null): void {
  terminais.set(terminalId, cardId)
  cardsDeOrigem.set(terminalId, cardId)
  perfis.set(terminalId, perfil)
  perfilIds.set(terminalId, perfilId)
}

/** A aba passou a trabalhar em outro card: eventos, avisos e evals seguem nele. */
export function trocarCardDoTerminal(terminalId: number, cardId: string | null): void {
  if (!terminais.has(terminalId) || terminais.get(terminalId) === cardId) return
  terminais.set(terminalId, cardId)
  const sessao = sessoes.get(terminalId)
  if (!sessao) return
  sessoes.set(terminalId, { ...sessao, cardId })
  avisar()
}

/** Guarda a conversa no histórico, para retomar depois com --resume. */
function anotarConversa(terminalId: number, carga: Record<string, unknown>, pedido?: unknown): void {
  registrarConversa({
    terminalId,
    sessaoId: carga.session_id,
    pasta: carga.cwd,
    cardId: terminais.get(terminalId) ?? null,
    perfilId: perfilIds.get(terminalId) ?? null,
    pedido,
    custoUsd: usos.get(terminalId)?.custoUsd ?? null
  })
}

/** Card e perfil da aba, para o eval da resposta. null = a aba já fechou. */
export function dadosDoTerminal(terminalId: number): { cardId: string | null; perfilId: string | null } | null {
  if (!terminais.has(terminalId)) return null
  return { cardId: terminais.get(terminalId) ?? null, perfilId: perfilIds.get(terminalId) ?? null }
}

/** Nome do perfil do terminal, para marcar os eventos que vierem dele. */
export function perfilDoTerminal(terminalId: number): string | null {
  return perfis.get(terminalId) ?? null
}

/** O shell fechou: o Claude Code que rodava nele também. */
export function esquecerTerminalIa(terminalId: number): void {
  comPerfil(perfilDoTerminal(terminalId), () => registrarUsoFinal(terminalId))
  terminais.delete(terminalId)
  cardsDeOrigem.delete(terminalId)
  perfis.delete(terminalId)
  perfilIds.delete(terminalId)
  conversaFechou(terminalId)
  if (sessoes.delete(terminalId)) avisar()
}

function mudarEstado(terminalId: number, estado: EstadoIa): void {
  const atual = sessoes.get(terminalId)
  if (atual?.estado === estado) return
  sessoes.set(terminalId, {
    terminalId,
    cardId: terminais.get(terminalId) ?? null,
    estado,
    desde: new Date().toISOString(),
    perfil: perfis.get(terminalId) ?? PERFIL_PADRAO
  })
  avisar()
}

function numeroEntre(valor: unknown, min: number, max: number): number | null {
  return typeof valor === 'number' && Number.isFinite(valor) && valor >= min && valor <= max ? valor : null
}

function campo(valor: unknown, chave: string): unknown {
  return typeof valor === 'object' && valor !== null ? (valor as Record<string, unknown>)[chave] : undefined
}

function limiteDe(valor: unknown): LimiteIa | null {
  const pct = numeroEntre(campo(valor, 'used_percentage'), 0, 100)
  if (pct === null) return null
  // resets_at vem em segundos desde 1970.
  const renova = numeroEntre(campo(valor, 'resets_at'), 0, 1e11)
  return { pct, renovaEm: renova === null ? null : new Date(renova * 1000).toISOString() }
}

/**
 * Recebe o que a status line do Claude Code repassou. Ela roda logo que a
 * sessão abre, então também serve de sinal de início: o hook SessionStart
 * por HTTP não chega.
 */
export function receberUso(terminalId: number, carga: unknown): void {
  if (!terminais.has(terminalId) || typeof carga !== 'object' || carga === null) return
  anotarConversa(terminalId, carga as Record<string, unknown>)
  const limites = campo(carga, 'rate_limits')
  const modelo = textoDe(campo(campo(carga, 'model'), 'display_name'), 60)
  const uso: UsoIa = {
    modelo: modelo || null,
    contextoPct: numeroEntre(campo(campo(carga, 'context_window'), 'used_percentage'), 0, 100),
    custoUsd: numeroEntre(campo(campo(carga, 'cost'), 'total_cost_usd'), 0, 1e6),
    limite5h: limiteDe(campo(limites, 'five_hour')),
    limite7d: limiteDe(campo(limites, 'seven_day')),
    em: new Date().toISOString()
  }
  usos.set(terminalId, uso)
  guardarLimites(perfis.get(terminalId) ?? PERFIL_PADRAO, uso)
  if (sessoes.has(terminalId)) avisar()
  else mudarEstado(terminalId, 'esperando')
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
      anotarConversa(terminalId, dados, dados.prompt)
      mudarEstado(terminalId, 'trabalhando')
      break
    case 'PreToolUse':
      mudarEstado(terminalId, 'trabalhando')
      break
    case 'PostToolUseFailure':
      mudarEstado(terminalId, 'trabalhando')
      break
    case 'PostToolUse':
      mudarEstado(terminalId, 'trabalhando')
      if (cardId) registrarNoCard(cardId, dados)
      break
    case 'Notification': {
      mudarEstado(terminalId, 'esperando')
      // Só o tipo decide o texto: o `message` pode trazer o comando pedido.
      const motivo = motivoDoNotification(dados.notification_type)
      if (motivo) mudancasIa.emit('aviso', { terminalId, tipo: 'esperando', motivo })
      break
    }
    case 'StopFailure':
      // A resposta acabou por erro da API (no lugar do Stop).
      anotarConversa(terminalId, dados)
      mudarEstado(terminalId, 'terminou')
      mudancasIa.emit('aviso', { terminalId, tipo: 'erro', motivo: motivoDoErro(dados.error) })
      break
    case 'Stop':
      anotarConversa(terminalId, dados)
      mudarEstado(terminalId, 'terminou')
      // Fim da resposta: a revisão confere se a tarefa mudou arquivos.
      mudancasIa.emit('fim-tarefa', terminalId)
      break
    case 'SessionEnd':
      anotarConversa(terminalId, dados)
      conversaFechou(terminalId)
      registrarUsoFinal(terminalId)
      if (sessoes.delete(terminalId)) avisar()
      if (cardId) registrarEventoExterno(cardId, 'sessao', 'sistema', 'Sessão do Claude Code encerrada')
      // Conversa nova (ou /clear) é tarefa nova: não herda o card da anterior.
      trocarCardDoTerminal(terminalId, cardsDeOrigem.get(terminalId) ?? null)
      break
    default:
      break
  }
}
