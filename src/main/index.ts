import { join } from 'node:path'
import { app, BrowserWindow, ipcMain, session, shell, type IpcMainInvokeEvent } from 'electron'
import { IPC, type AppInfo } from '../shared/api'
import { isAppUrl } from './security'

const isDev = !app.isPackaged && Boolean(process.env.ELECTRON_RENDERER_URL)

function createWindow(): BrowserWindow {
  const win = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 960,
    minHeight: 600,
    show: false,
    title: 'Bigorna',
    backgroundColor: '#1A1714',
    autoHideMenuBar: true,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      // Base segura: o renderer nunca toca no Node.
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      webSecurity: true,
      webviewTag: false
    }
  })

  win.once('ready-to-show', () => win.show())

  // Links externos abrem no navegador do sistema, nunca dentro do app.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://')) void shell.openExternal(url)
    return { action: 'deny' }
  })

  // O renderer só navega dentro do próprio app.
  win.webContents.on('will-navigate', (event, url) => {
    if (!isAppUrl(url, process.env.ELECTRON_RENDERER_URL)) event.preventDefault()
  })

  if (isDev && process.env.ELECTRON_RENDERER_URL) {
    void win.loadURL(process.env.ELECTRON_RENDERER_URL)
  } else {
    void win.loadFile(join(__dirname, '../renderer/index.html'))
  }

  return win
}

/** Só aceita IPC vindo de páginas do próprio app. */
function assertTrustedSender(event: IpcMainInvokeEvent): void {
  const url = event.senderFrame?.url ?? ''
  if (!isAppUrl(url, process.env.ELECTRON_RENDERER_URL)) {
    throw new Error(`IPC recusado de origem não confiável: ${url}`)
  }
}

function registerIpc(): void {
  ipcMain.handle(IPC.appInfo, (event): AppInfo => {
    assertTrustedSender(event)
    return { name: app.getName(), version: app.getVersion(), platform: process.platform }
  })
}

if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  app.on('second-instance', () => {
    const [win] = BrowserWindow.getAllWindows()
    if (win) {
      if (win.isMinimized()) win.restore()
      win.focus()
    }
  })

  void app.whenReady().then(() => {
    if (process.platform === 'win32') app.setAppUserModelId('dev.bigorna.app')

    // Nenhuma permissão do navegador (câmera, microfone, notificações...) por padrão.
    session.defaultSession.setPermissionRequestHandler((_wc, _perm, callback) => callback(false))

    registerIpc()
    createWindow()

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow()
    })
  })

  // Nenhuma janela pode criar <webview>.
  app.on('web-contents-created', (_event, contents) => {
    contents.on('will-attach-webview', (event) => event.preventDefault())
  })

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit()
  })
}
