/**
 * Como cada CLI recebe uma imagem, conferido na documentação oficial (19/12/2026):
 * - Claude Code: "Analyze this image: /path/to/your/image.png" (caminho no
 *   prompt) e arrastar a imagem para a janela (code.claude.com/docs/en/common-workflows).
 * - Codex: "Paste an image into the interactive composer" e `codex -i arquivo.png`
 *   (learn.chatgpt.com/codex/image-inputs). A página não diz a tecla de colar nem
 *   se um caminho colado vira anexo: a Bigorna cola o caminho, como o Windows
 *   Terminal faz ao soltar um arquivo, e avisa que isso não está na documentação.
 * - Gemini CLI: o `@` está documentado só para arquivos de texto e pastas, e a
 *   colagem só para texto (geminicli.com/docs). Sem caminho confirmado para imagem.
 */

export type CliDaAba = 'claude' | 'codex' | 'gemini'

export interface AdaptadorImagem {
  cli: CliDaAba | null
  nome: string
  /** caminho: cola o caminho do arquivo no prompt. nenhuma: não há jeito documentado. */
  entrega: 'caminho' | 'nenhuma'
  /** Como a CLI escreve a referência ao arquivo. */
  formato: (caminho: string) => string
  /** Recado mostrado junto da miniatura (vazio quando está tudo documentado). */
  aviso: string
}

/** Caminho como o Windows Terminal cola: entre aspas só quando tem espaço. */
export function citarCaminho(caminho: string): string {
  return /\s/.test(caminho) ? `"${caminho}"` : caminho
}

export const ADAPTADORES: Record<CliDaAba, AdaptadorImagem> = {
  claude: { cli: 'claude', nome: 'Claude Code', entrega: 'caminho', formato: citarCaminho, aviso: '' },
  codex: {
    cli: 'codex',
    nome: 'Codex',
    entrega: 'caminho',
    formato: citarCaminho,
    aviso: 'A documentação do Codex não diz se um caminho colado vira anexo. Se ele não ler a imagem, use codex -i com o caminho.'
  },
  gemini: {
    cli: 'gemini',
    nome: 'Gemini CLI',
    entrega: 'nenhuma',
    formato: (caminho) => `@${citarCaminho(caminho)}`,
    aviso: 'A documentação do Gemini CLI não mostra como mandar imagem. Dá para colar o caminho com @ e ver se ele lê.'
  }
}

export const SEM_CLI: AdaptadorImagem = {
  cli: null,
  nome: 'shell',
  entrega: 'nenhuma',
  formato: citarCaminho,
  aviso: 'Nenhuma CLI de IA aberta nesta aba. O print está salvo; dá para colar só o caminho do arquivo.'
}

export function adaptadorPara(cli: CliDaAba | null): AdaptadorImagem {
  return cli ? ADAPTADORES[cli] : SEM_CLI
}
