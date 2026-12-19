/**
 * Terminais vivos desta janela, pelo id da sessão do main. A revisão e a
 * biblioteca de prompts colam texto pela aba certa sem conhecer o xterm.
 */

interface TerminalVivo {
  /** Cola como colagem (o xterm usa bracketed paste quando o programa pediu) e, se pedido, envia. */
  colar: (texto: string, enviar: boolean) => void
  focar: () => void
  /**
   * O programa da frente ligou a colagem protegida (modo 2004)? As CLIs de IA
   * ligam; o PowerShell não, e lá cada linha colada viraria um comando executado.
   */
  aceitaColagem: () => boolean
}

const vivos = new Map<number, TerminalVivo>()

export function registrarTerminalVivo(id: number, terminal: TerminalVivo): () => void {
  vivos.set(id, terminal)
  return () => {
    if (vivos.get(id) === terminal) vivos.delete(id)
  }
}

/**
 * Tira caracteres de controle (menos quebra de linha e tab): um ESC no meio
 * do texto encerraria a colagem antes da hora e viraria tecla para a CLI.
 */
export function limparParaColar(texto: string): string {
  return texto.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b-\u001f\u007f-\u009f]/g, '')
}

export type ResultadoColagem = 'ok' | 'sem-aba' | 'sem-ia'

export function colarNoTerminal(id: number, texto: string, enviar: boolean): ResultadoColagem {
  const terminal = vivos.get(id)
  if (!terminal) return 'sem-aba'
  if (!terminal.aceitaColagem()) return 'sem-ia'
  terminal.colar(limparParaColar(texto), enviar)
  terminal.focar()
  return 'ok'
}

export const RECADO_COLAGEM: Record<Exclude<ResultadoColagem, 'ok'>, string> = {
  'sem-aba': 'Esta aba não está mais aberta.',
  'sem-ia': 'Nenhuma IA aberta nesta aba. No shell puro, cada linha colada viraria um comando: abra a CLI antes.'
}

/* Atalhos de prompt: o terminal deixa passar só estes (o resto do Ctrl+Shift segue para o shell). */
let atalhosDePrompt = new Set<string>()

export function definirAtalhosDePrompt(atalhos: Iterable<string>): void {
  atalhosDePrompt = new Set(atalhos)
}

export function ehAtalhoDePrompt(atalho: string | null): boolean {
  return atalho !== null && atalhosDePrompt.has(atalho)
}

/** Pede ao Terminal para abrir a biblioteca na aba ativa (vem da paleta). */
export const EVENTO_PROMPTS = 'bigorna:prompts'
