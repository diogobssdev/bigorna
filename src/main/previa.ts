import { BrowserWindow, WebContentsView, ipcMain, session, shell, type Session } from 'electron'
import { IPC, type EstadoPrevia } from '../shared/api'
import { assertTrustedSender } from './security'

/**
 * Prévia do servidor de desenvolvimento ao lado do terminal. O desenho de
 * segurança está em docs/seguranca-previa.md: a página é tratada como um site
 * qualquer, numa sessão própria em memória, sem preload e só com endereços locais.
 */

const PARTICAO = 'bigorna-previa'
const HOSTS_LOCAIS = new Set(['localhost', '127.0.0.1', '[::1]'])

/** URL da página: só http local, sem usuário e senha. */
export function enderecoDePrevia(bruto: unknown): URL | null {
  if (typeof bruto !== 'string' || bruto.length > 2_000) return null
  let url: URL
  try {
    url = new URL(bruto)
  } catch {
    return null
  }
  if (url.protocol !== 'http:' || !HOSTS_LOCAIS.has(url.hostname)) return null
  if (url.username || url.password) return null
  return url
}

/** Recursos que a página pode pedir: os mesmos hosts locais (http e ws) e dados embutidos. */
function recursoPermitido(bruto: string): boolean {
  let url: URL
  try {
    url = new URL(bruto)
  } catch {
    return false
  }
  if (url.protocol === 'data:' || url.protocol === 'blob:') return true
  return (url.protocol === 'http:' || url.protocol === 'ws:') && HOSTS_LOCAIS.has(url.hostname)
}

let sessaoPronta: Session | null = null

function sessaoDaPrevia(): Session {
  if (sessaoPronta) return sessaoPronta
  // Sem "persist:": em memória, separada da janela principal, nada fica no disco.
  const s = session.fromPartition(PARTICAO)
  s.setPermissionRequestHandler((_wc, _permissao, callback) => callback(false))
  s.setPermissionCheckHandler(() => false)
  s.setDevicePermissionHandler(() => false)
  s.on('will-download', (event) => event.preventDefault())
  // Nada sai da máquina pela prévia: CDN, fontes e analytics remotos são cancelados.
  s.webRequest.onBeforeRequest((detalhes, callback) => callback({ cancel: !recursoPermitido(detalhes.url) }))
  sessaoPronta = s
  return s
}

interface Previa {
  vista: WebContentsView
  janela: BrowserWindow
}

/** Uma prévia por janela, criada na primeira vez que o renderer pede. */
const previas = new Map<number, Previa>()

function avisar(p: Previa, parcial: Partial<EstadoPrevia> = {}): void {
  if (p.janela.isDestroyed()) return
  const wc = p.vista.webContents
  const estado: EstadoPrevia = {
    url: wc.getURL(),
    titulo: wc.getTitle(),
    carregando: wc.isLoading(),
    erro: null,
    ...parcial
  }
  p.janela.webContents.send(IPC.previaEstado, estado)
}

function bloquearSaida(event: { preventDefault: () => void }, url: string): void {
  if (enderecoDePrevia(url)) return
  event.preventDefault()
  // Link para fora abre no navegador do sistema, como no resto do app.
  if (url.startsWith('https://')) void shell.openExternal(url)
}

function criar(janela: BrowserWindow): Previa {
  const vista = new WebContentsView({
    webPreferences: {
      session: sessaoDaPrevia(),
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      nodeIntegrationInSubFrames: false,
      webviewTag: false,
      webSecurity: true,
      devTools: false,
      spellcheck: false
    }
  })
  const p: Previa = { vista, janela }
  const wc = vista.webContents

  wc.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://')) void shell.openExternal(url)
    return { action: 'deny' }
  })
  wc.on('will-navigate', bloquearSaida)
  wc.on('will-redirect', bloquearSaida)
  wc.on('will-frame-navigate', (event) => bloquearSaida(event, event.url))

  wc.on('did-start-loading', () => avisar(p, { carregando: true }))
  wc.on('did-stop-loading', () => avisar(p))
  wc.on('page-title-updated', () => avisar(p))
  wc.on('did-fail-load', (_e, codigo, descricao, url, principal) => {
    // -3 é navegação interrompida por outra: não é erro para mostrar.
    if (principal && codigo !== -3) {
      avisar(p, { url, carregando: false, erro: `Não carregou (${descricao}). O servidor está rodando?` })
    }
  })
  wc.on('render-process-gone', () => avisar(p, { carregando: false, erro: 'A página parou. Recarregue.' }))

  janela.contentView.addChildView(vista)
  vista.setVisible(false)
  janela.once('closed', () => fechar(janela.id))
  previas.set(janela.id, p)
  return p
}

function fechar(idJanela: number): void {
  const p = previas.get(idJanela)
  if (!p) return
  previas.delete(idJanela)
  if (!p.janela.isDestroyed()) p.janela.contentView.removeChildView(p.vista)
  p.vista.webContents.close()
}

function janelaDe(event: Electron.IpcMainInvokeEvent | Electron.IpcMainEvent): BrowserWindow {
  const janela = BrowserWindow.fromWebContents(event.sender)
  if (!janela) throw new Error('Janela não encontrada')
  return janela
}

/** Retângulo vindo do renderer: números finitos, arredondados e dentro da janela. */
function retanguloValido(valor: unknown, janela: BrowserWindow): Electron.Rectangle | null {
  if (typeof valor !== 'object' || valor === null) return null
  const r = valor as Record<string, unknown>
  const numeros = [r.x, r.y, r.largura, r.altura]
  if (!numeros.every((n) => typeof n === 'number' && Number.isFinite(n))) return null
  const [largJanela, altJanela] = janela.getContentSize()
  const x = Math.max(0, Math.min(Math.round(r.x as number), largJanela))
  const y = Math.max(0, Math.min(Math.round(r.y as number), altJanela))
  const width = Math.max(0, Math.min(Math.round(r.largura as number), largJanela - x))
  const height = Math.max(0, Math.min(Math.round(r.altura as number), altJanela - y))
  return width > 0 && height > 0 ? { x, y, width, height } : null
}

export function registrarPrevia(): void {
  ipcMain.handle(IPC.previaAbrir, async (event, bruto: unknown): Promise<void> => {
    assertTrustedSender(event)
    const url = enderecoDePrevia(bruto)
    if (!url) throw new Error('A prévia só abre endereços locais: http://localhost, 127.0.0.1 ou [::1]')
    const janela = janelaDe(event)
    const p = previas.get(janela.id) ?? criar(janela)
    // Falha de carga chega pelo did-fail-load; aqui só não deixa a promessa estourar.
    await p.vista.webContents.loadURL(url.toString()).catch(() => undefined)
  })

  ipcMain.on(IPC.previaPosicionar, (event, valor: unknown) => {
    try {
      assertTrustedSender(event)
    } catch {
      return
    }
    const janela = BrowserWindow.fromWebContents(event.sender)
    const p = janela && previas.get(janela.id)
    if (!p) return
    const retangulo = valor === null ? null : retanguloValido(valor, p.janela)
    if (retangulo) p.vista.setBounds(retangulo)
    p.vista.setVisible(retangulo !== null)
  })

  ipcMain.handle(IPC.previaRecarregar, (event): void => {
    assertTrustedSender(event)
    previas.get(janelaDe(event).id)?.vista.webContents.reload()
  })

  ipcMain.handle(IPC.previaFechar, (event): void => {
    assertTrustedSender(event)
    fechar(janelaDe(event).id)
  })
}

