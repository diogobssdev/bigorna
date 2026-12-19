import { randomBytes } from 'node:crypto'
import { existsSync, mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { basename, dirname, join, relative, resolve, sep } from 'node:path'

/**
 * Prints colados no terminal: arquivos temporários em <pasta>/.bigorna/screenshots.
 * A pasta .bigorna se ignora sozinha (um .gitignore com "*" dentro dela), para
 * nunca mexer no .gitignore do projeto nem aparecer no git status.
 * Sem Electron aqui, para dar para testar.
 */

export const PASTA_PRINTS = join('.bigorna', 'screenshots')
export const DIAS_GUARDADOS = 7
/** Nome dos prints que a Bigorna cria: só esses entram na limpeza e no descarte. */
const NOME_PRINT = /^print-\d{8}-\d{6}-[0-9a-f]{6}\.png$/
const EXTENSOES_IMAGEM = /\.(png|jpe?g|gif|webp|bmp)$/i
export const MAX_BYTES_IMAGEM = 20 * 1024 * 1024

export function ehImagem(caminho: string): boolean {
  return EXTENSOES_IMAGEM.test(caminho)
}

/** Garante <base>/.bigorna/screenshots e o .gitignore que esconde a .bigorna inteira. */
export function garantirPastaDePrints(base: string): string {
  const pasta = join(base, PASTA_PRINTS)
  mkdirSync(pasta, { recursive: true })
  const ignorar = join(base, '.bigorna', '.gitignore')
  if (!existsSync(ignorar)) writeFileSync(ignorar, '# Arquivos temporários da Bigorna (prints colados no terminal)\n*\n', 'utf8')
  return pasta
}

function doisDigitos(n: number): string {
  return String(n).padStart(2, '0')
}

export function nomeDoPrint(quando: Date = new Date()): string {
  const data = `${quando.getFullYear()}${doisDigitos(quando.getMonth() + 1)}${doisDigitos(quando.getDate())}`
  const hora = `${doisDigitos(quando.getHours())}${doisDigitos(quando.getMinutes())}${doisDigitos(quando.getSeconds())}`
  return `print-${data}-${hora}-${randomBytes(3).toString('hex')}.png`
}

export function salvarPrint(base: string, png: Buffer, quando: Date = new Date()): string {
  if (png.length === 0) throw new Error('Imagem vazia')
  if (png.length > MAX_BYTES_IMAGEM) throw new Error('A imagem passa de 20 MB')
  const caminho = join(garantirPastaDePrints(base), nomeDoPrint(quando))
  writeFileSync(caminho, png, { flag: 'wx' })
  return caminho
}

/** É um print criado pela Bigorna dentro de <base>/.bigorna/screenshots? Só esses podem ser apagados. */
export function ehPrintDaBigorna(base: string, caminho: string): boolean {
  const pasta = resolve(base, PASTA_PRINTS)
  const alvo = resolve(caminho)
  const rel = relative(pasta, dirname(alvo))
  return rel === '' && !rel.startsWith('..') && !alvo.includes(`${sep}..${sep}`) && NOME_PRINT.test(basename(alvo))
}

export function descartarPrint(base: string, caminho: string): boolean {
  if (!ehPrintDaBigorna(base, caminho) || !existsSync(caminho)) return false
  rmSync(caminho, { force: true })
  return true
}

/** Apaga os prints da Bigorna com mais de `dias`. Outros arquivos da pasta ficam. */
export function limparPrintsAntigos(base: string, dias: number = DIAS_GUARDADOS, agora: number = Date.now()): number {
  const pasta = join(base, PASTA_PRINTS)
  if (!existsSync(pasta)) return 0
  const limite = agora - dias * 24 * 60 * 60 * 1000
  let apagados = 0
  for (const nome of readdirSync(pasta)) {
    if (!NOME_PRINT.test(nome)) continue
    const caminho = join(pasta, nome)
    try {
      if (statSync(caminho).mtimeMs < limite) {
        rmSync(caminho, { force: true })
        apagados++
      }
    } catch {
      // Arquivo sumiu ou está preso: fica para a próxima limpeza.
    }
  }
  return apagados
}
