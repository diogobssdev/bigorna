import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { BrowserWindow, ipcMain, screen } from 'electron'
import { ACOES_AVISO, IPC, type AcaoAviso, type AvisoNaTela } from '../shared/api'
import { assertTrustedSender, isAppUrl } from './security'

/**
 * Pop-up da Bigorna no canto de cima da tela (o de baixo é dos toasts do
 * Windows). Janela sem moldura que nunca rouba o foco, com as mesmas travas
 * da principal e um preload que só recebe o texto e devolve o clique.
 */

const LARGURA = 380
const ALTURA = 124
const MARGEM = 16
/** Pedido de permissão deixa o trabalho parado: fica mais tempo na tela. */
const TEMPO_MS = { esperando: 20_000, outros: 8_000 }

let janela: BrowserWindow | null = null
let pronta: Promise<void> | null = null
let sumico: NodeJS.Timeout | null = null
let duracao = TEMPO_MS.outros
let aoAgir: ((acao: 'abrir' | 'revisao') => void) | null = null

function criar(): Promise<void> {
  const nova = new BrowserWindow({
    width: LARGURA,
    height: ALTURA,
    show: false,
    frame: false,
    transparent: true,
    resizable: false,
    movable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    focusable: false,
    alwaysOnTop: true,
    title: 'Aviso da Bigorna',
    webPreferences: {
      preload: join(__dirname, '../preload/aviso.js'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      webSecurity: true,
      webviewTag: false
    }
  })
  nova.setAlwaysOnTop(true, 'pop-up-menu')
  nova.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  nova.webContents.on('will-navigate', (evento) => evento.preventDefault())
  nova.on('closed', () => {
    if (janela === nova) {
      janela = null
      pronta = null
    }
  })
  janela = nova
  const dev = process.env.ELECTRON_RENDERER_URL
  const carregar = dev
    ? nova.loadURL(`${dev}/aviso.html`)
    : nova.loadURL(pathToFileURL(join(__dirname, '../renderer/aviso.html')).href)
  return carregar.then(() => undefined)
}

function posicionar(alvo: BrowserWindow): void {
  const area = screen.getPrimaryDisplay().workArea
  alvo.setBounds({ x: area.x + area.width - LARGURA - MARGEM, y: area.y + MARGEM, width: LARGURA, height: ALTURA })
}

function esconder(): void {
  if (sumico) clearTimeout(sumico)
  sumico = null
  if (janela && !janela.isDestroyed()) janela.hide()
}

function agendarSumico(): void {
  if (sumico) clearTimeout(sumico)
  sumico = setTimeout(esconder, duracao)
}

export async function mostrarFlutuante(aviso: AvisoNaTela, agir: (acao: 'abrir' | 'revisao') => void): Promise<void> {
  pronta ??= criar()
  await pronta
  if (!janela || janela.isDestroyed()) return
  aoAgir = agir
  duracao = aviso.tipo === 'esperando' ? TEMPO_MS.esperando : TEMPO_MS.outros
  posicionar(janela)
  janela.webContents.send(IPC.avisoMostrar, aviso)
  // showInactive: aparece sem tirar o foco do que a pessoa está fazendo.
  janela.showInactive()
  agendarSumico()
}

export function fecharFlutuante(): void {
  if (janela && !janela.isDestroyed()) janela.destroy()
  janela = null
  pronta = null
}

export function registrarAvisoFlutuante(): void {
  ipcMain.on(IPC.avisoAgir, (evento, valor: unknown) => {
    try {
      assertTrustedSender(evento)
    } catch {
      return
    }
    // Só a página do pop-up fala por este canal.
    if (!janela || evento.sender !== janela.webContents) return
    if (!isAppUrl(evento.sender.getURL(), process.env.ELECTRON_RENDERER_URL)) return
    if (!(ACOES_AVISO as readonly unknown[]).includes(valor)) return
    const acao = valor as AcaoAviso
    if (acao === 'segurar') {
      if (sumico) clearTimeout(sumico)
      sumico = null
    } else if (acao === 'soltar') agendarSumico()
    else {
      esconder()
      if (acao !== 'fechar') aoAgir?.(acao)
    }
  })
}
