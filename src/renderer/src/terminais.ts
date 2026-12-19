/**
 * Terminais vivos desta janela, pelo id da sessão do main. A revisão e a
 * biblioteca de prompts colam texto pela aba certa sem conhecer o xterm.
 */

interface TerminalVivo {
  /** Cola como colagem (o xterm usa bracketed paste quando o programa pediu) e, se pedido, envia. */
  colar: (texto: string, enviar: boolean) => void
  focar: () => void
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

export function colarNoTerminal(id: number, texto: string, enviar: boolean): boolean {
  const terminal = vivos.get(id)
  if (!terminal) return false
  terminal.colar(limparParaColar(texto), enviar)
  terminal.focar()
  return true
}
