import type { Coluna } from '../../../shared/api'
import { pCan, pTex, qCan, qTex, tCan, tTex } from './objetos'
import { pincel } from './pecas'

/** Texturas desenhadas à mão: a lousa da sprint, a tela do monitor e o pergaminho. */

export interface CardNaLousa {
  id: string
  titulo: string
  /** Tem uma IA trabalhando nele agora. */
  ia: boolean
}
export interface ColunaNaLousa {
  nome: Coluna
  total: number
  cards: CardNaLousa[]
}
/** Quantos papéis cabem numa coluna da lousa. */
export const PAPEIS_POR_COLUNA = 4

function quebra(g: CanvasRenderingContext2D, texto: string, x: number, y: number, largura: number, linha: number, maximo: number): void {
  const linhas: string[] = ['']
  for (const palavra of texto.split(' ')) {
    const junto = `${linhas[linhas.length - 1]} ${palavra}`.trim()
    if (g.measureText(junto).width <= largura) linhas[linhas.length - 1] = junto
    else linhas.push(palavra)
  }
  const cabe = linhas.slice(0, maximo)
  if (linhas.length > maximo) cabe[maximo - 1] += '…'
  cabe.forEach((l, i) => g.fillText(l, x, y + i * linha, largura))
}

let ultimaLousa = ''
export function desenhaLousa(colunas: ColunaNaLousa[], forca = false): void {
  const chave = JSON.stringify(colunas)
  // Sem mudança, não reenvia a textura para a placa de vídeo.
  if (!forca && chave === ultimaLousa) return
  ultimaLousa = chave
  const g = pincel(qCan)
  const W = qCan.width
  const H = qCan.height
  g.fillStyle = '#1e2623'
  g.fillRect(0, 0, W, H)
  for (let i = 0; i < 26; i++) {
    g.fillStyle = `rgb(220 235 225/${0.006 + (i % 4) * 0.004})`
    g.beginPath()
    g.ellipse((i * 317) % W, (i * 191) % H, 190 + (i % 5) * 50, 34 + (i % 3) * 22, -0.25, 0, 7)
    g.fill()
  }
  g.fillStyle = '#f3efe4'
  g.font = '600 58px "Space Grotesk Variable",sans-serif'
  g.fillText('Sprint atual', 36, 76)
  const cw = (W - 36 * 2 - 3 * 20) / 4
  colunas.forEach((coluna, i) => {
    const x = 36 + i * (cw + 20)
    g.fillStyle = '#e6e2d5'
    g.font = '600 32px "Space Grotesk Variable",sans-serif'
    g.fillText(coluna.nome, x + 6, 146)
    g.textAlign = 'right'
    g.fillText(String(coluna.total), x + cw - 6, 146)
    g.textAlign = 'left'
    g.strokeStyle = 'rgb(243 239 228/55%)'
    g.lineWidth = 4
    g.lineCap = 'round'
    g.beginPath()
    g.moveTo(x + 4, 163)
    g.quadraticCurveTo(x + cw / 2, 159, x + cw - 4, 164)
    if (i) {
      g.moveTo(x - 10, 112)
      g.lineTo(x - 11, H - 34)
    }
    g.stroke()
    coluna.cards.slice(0, PAPEIS_POR_COLUNA).forEach((card, k) => {
      g.save()
      g.translate(x + cw / 2, 254 + k * 154)
      g.rotate((((k * 7 + i * 5) % 5) - 2) * 0.007)
      g.translate(-cw / 2, -70)
      g.fillStyle = 'rgb(0 0 0/35%)'
      g.fillRect(8, 8, cw - 8, 138)
      g.fillStyle = card.ia ? '#ffb24a' : coluna.nome === 'Feito' ? '#cfe3c4' : '#efe3cd'
      g.fillRect(4, 2, cw - 8, 138)
      g.fillStyle = '#4a3a2a'
      g.font = '500 21px "JetBrains Mono",monospace'
      g.fillText(card.id, 20, 34)
      g.fillStyle = '#1b1713'
      g.font = '600 26px Inter,sans-serif'
      quebra(g, card.titulo, 20, 68, cw - 36, 31, 2)
      g.restore()
    })
  })
  qTex.needsUpdate = true
}

/** O monitor mostra só o estado da IA, nunca o conteúdo do terminal. */
export function desenhaMonitor(linhas: string[]): void {
  const g = pincel(tCan)
  g.fillStyle = '#120b06'
  g.fillRect(0, 0, 512, 340)
  g.font = '500 25px "JetBrains Mono",monospace'
  ;['bigorna', ...linhas, '❯ ▌'].forEach((linha, i) => {
    g.fillStyle = linha.startsWith('❯') ? '#ffc36b' : '#d98a3a'
    g.fillText(linha.slice(0, 31), 24, 52 + i * 40)
  })
  tTex.needsUpdate = true
}

export function desenhaPergaminho(): void {
  const g = pincel(pCan)
  g.fillStyle = '#e6d6b4'
  g.fillRect(0, 0, 384, 512)
  g.fillStyle = 'rgb(140 95 45/14%)'
  g.fillRect(0, 0, 16, 512)
  g.fillRect(368, 0, 16, 512)
  g.fillStyle = '#7d2c20'
  g.font = '700 46px "Space Grotesk Variable",sans-serif'
  g.fillText('CLAUDE.md', 44, 84)
  g.font = '600 27px Inter,sans-serif'
  const larguras = [280, 210, 250, 170, 290, 130]
  ;['Regras', 'Agentes', 'MCPs'].forEach((nome, i) => {
    const y = 146 + i * 122
    g.fillStyle = '#4a3826'
    g.fillText(nome, 44, y)
    g.fillStyle = 'rgb(74 56 38/55%)'
    for (let k = 0; k < 2; k++) g.fillRect(44, y + 22 + k * 24, larguras[i * 2 + k], 8)
  })
  pTex.needsUpdate = true
}
