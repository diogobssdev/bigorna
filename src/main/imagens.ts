import { app, clipboard, nativeImage, type NativeImage } from 'electron'
import { existsSync, statSync } from 'node:fs'
import { join } from 'node:path'
import type { ImagemNoTerminal } from '../shared/api'
import { ErroKanban, listarProjetos } from './kanban'
import { MAX_BYTES_IMAGEM, descartarPrint, ehImagem, limparPrintsAntigos, salvarPrint } from './prints'
import { cliDaAba } from './processos'
import { dadosDaAba } from './terminal'

/**
 * Imagens no terminal: o main lê a área de transferência e grava o print na
 * pasta da aba. O renderer só recebe o caminho, uma miniatura pequena e o nome da CLI.
 */

const LARGURA_MINIATURA = 320

/** Aba de projeto guarda na pasta dela; aba pessoal, na pasta temporária do app. */
function baseDosPrints(aba: { pasta: string; deProjeto: boolean }): string {
  return aba.deProjeto ? aba.pasta : join(app.getPath('temp'), 'bigorna')
}

function abaDoDono(id: unknown, dono: number): { pasta: string; pid: number; deProjeto: boolean } {
  const aba = dadosDaAba(id, dono)
  if (!aba) throw new ErroKanban('Esta aba não está mais aberta')
  return aba
}

function miniatura(imagem: NativeImage): string {
  const { width } = imagem.getSize()
  return (width > LARGURA_MINIATURA ? imagem.resize({ width: LARGURA_MINIATURA, quality: 'good' }) : imagem).toDataURL()
}

async function descrever(imagem: NativeImage, caminho: string, pid: number, temporario: boolean): Promise<ImagemNoTerminal> {
  const { width, height } = imagem.getSize()
  return { caminho, miniatura: miniatura(imagem), largura: width, altura: height, temporario, cli: await cliDaAba(pid) }
}

/** O print do Win+Shift+S e do Print Screen chega como image/png no Electron 45. */
async function pngDaAreaDeTransferencia(): Promise<Buffer | null> {
  for (const item of await clipboard.read()) {
    if (!item.types.includes('image/png')) continue
    const dados = await item.getType('image/png')
    if (!(dados instanceof Blob) || dados.size === 0) continue
    if (dados.size > MAX_BYTES_IMAGEM) throw new ErroKanban('A imagem passa de 20 MB')
    return Buffer.from(await dados.arrayBuffer())
  }
  return null
}

/** Ctrl+V com imagem: null quando a área de transferência não tem imagem (o texto segue o caminho normal). */
export async function colarImagem(id: unknown, dono: number): Promise<ImagemNoTerminal | null> {
  const aba = abaDoDono(id, dono)
  // Texto e imagem juntos (planilha, por exemplo): o texto ganha, como antes.
  if (await clipboard.readText()) return null
  const png = await pngDaAreaDeTransferencia()
  if (!png) return null
  const imagem = nativeImage.createFromBuffer(png)
  if (imagem.isEmpty()) return null
  const base = baseDosPrints(aba)
  limparPrintsAntigos(base)
  // Grava o PNG que veio do sistema, não uma recompressão da miniatura.
  const caminho = salvarPrint(base, png)
  return descrever(imagem, caminho, aba.pid, true)
}

/** Imagem solta no terminal: o caminho vem do arquivo que a pessoa arrastou (webUtils no preload). */
export async function soltarImagem(id: unknown, dono: number, caminho: unknown): Promise<ImagemNoTerminal> {
  const aba = abaDoDono(id, dono)
  if (typeof caminho !== 'string' || !ehImagem(caminho) || !existsSync(caminho)) throw new ErroKanban('Não é um arquivo de imagem')
  if (statSync(caminho).size > MAX_BYTES_IMAGEM) throw new ErroKanban('A imagem passa de 20 MB')
  const imagem = nativeImage.createFromPath(caminho)
  if (imagem.isEmpty()) throw new ErroKanban('Não deu para ler esta imagem')
  return descrever(imagem, caminho, aba.pid, false)
}

/** Descartar a miniatura apaga o arquivo só se for um print criado pela Bigorna. */
export function descartarImagem(id: unknown, dono: number, caminho: unknown): void {
  const aba = abaDoDono(id, dono)
  if (typeof caminho === 'string') descartarPrint(baseDosPrints(aba), caminho)
}

/** Ao abrir o app: prints com mais de 7 dias saem de cada projeto e da pasta temporária. */
export function limparPrintsAoAbrir(): void {
  const bases = [join(app.getPath('temp'), 'bigorna'), ...listarProjetos().map((p) => p.pasta)]
  for (const base of bases) {
    try {
      limparPrintsAntigos(base)
    } catch {
      // Pasta sem permissão ou fora do ar: tenta de novo na próxima abertura.
    }
  }
}
