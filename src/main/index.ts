import { release } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { app, BrowserWindow, ipcMain, nativeTheme, session, shell } from 'electron'
import { IPC, type AppInfo, type ServidorLocalInfo } from '../shared/api'
import { registrarAtualizacao } from './atualizacao'
import { abrirBanco, fecharBanco } from './banco'
import { marcarBoasVindas } from './conta'
import { registrarConta, servidorDaConta } from './contaIpc'
import { iniciarEvals, pararEvals } from './evals'
import { registrarIpcKanban } from './ipc'
import { semearBoasVindas } from './kanban'
import { semearPromptsIniciais } from './prompts'
import { conexaoLocal, iniciarServidorLocal, pararServidorLocal } from './mcp'
import { assertTrustedSender, isAppUrl } from './security'
import { registrarPrevia } from './previa'
import { registrarTerminal } from './terminal'
import { iniciarAvisos } from './notificacoes'
import { definirJanelaPrincipal, janelaPrincipal } from './janela'
import { registrarAvisoFlutuante } from './avisoFlutuante'
import { aplicarIdentidadeNaJanela, registrarIdentidade } from './identidade'
import icone from '../../resources/icon.png?asset'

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
    // No instalado o Windows já usa o ícone do .exe; aqui ele vale para o npm run dev e o preview.
    icon: icone,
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

  aplicarIdentidadeNaJanela(win)
  win.once('ready-to-show', () => win.show())
  definirJanelaPrincipal(win)
  iniciarAvisos(win)

  // Links externos abrem no navegador do sistema, nunca dentro do app.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://')) void shell.openExternal(url)
    return { action: 'deny' }
  })

  // O renderer só navega dentro do próprio app. Um arquivo solto na janela
  // também chega aqui como file://: só o index do app passa, senão a página
  // solta ganharia o preload.
  const indexDoApp = pathToFileURL(join(__dirname, '../renderer/index.html')).href
  win.webContents.on('will-navigate', (event, url) => {
    const doApp = isAppUrl(url, process.env.ELECTRON_RENDERER_URL)
    if (!doApp || (url.startsWith('file:') && url.split('#')[0] !== indexDoApp)) event.preventDefault()
  })

  if (isDev && process.env.ELECTRON_RENDERER_URL) {
    void win.loadURL(process.env.ELECTRON_RENDERER_URL)
  } else {
    void win.loadFile(join(__dirname, '../renderer/index.html'))
  }

  return win
}

/** Mica só existe no Windows 11 (build 22000 em diante). */
function suportaMica(): boolean {
  if (process.platform !== 'win32') return false
  const build = Number(release().split('.')[2])
  return Number.isFinite(build) && build >= 22000
}

function registerIpc(): void {
  ipcMain.handle(IPC.appInfo, (event): AppInfo => {
    assertTrustedSender(event)
    return { name: app.getName(), version: app.getVersion(), platform: process.platform }
  })
  ipcMain.handle(IPC.servidorLocal, (event): ServidorLocalInfo => {
    assertTrustedSender(event)
    const local = conexaoLocal()
    return { ativo: Boolean(local), endereco: local ? new URL(local.url).host : null }
  })
  ipcMain.handle(IPC.aparencia, (event, aparencia: unknown): { mica: boolean } => {
    assertTrustedSender(event)
    const a = (typeof aparencia === 'object' && aparencia !== null ? aparencia : {}) as Record<string, unknown>
    const claro = a.tema === 'claro'
    nativeTheme.themeSource = claro ? 'light' : 'dark'
    const win = BrowserWindow.fromWebContents(event.sender)
    if (!win) return { mica: false }
    const mica = a.mica === true && suportaMica()
    win.setBackgroundMaterial(mica ? 'mica' : 'none')
    // Com Mica o fundo da janela fica transparente; sem ela, a cor do tema evita clarão ao redimensionar.
    win.setBackgroundColor(mica ? '#00000000' : claro ? '#F6F2EC' : '#1A1714')
    return { mica }
  })
  registrarTerminal()
  registrarPrevia()
  registrarIpcKanban()
  registrarConta()
  registrarAtualizacao()
  registrarAvisoFlutuante()
}

if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  app.on('second-instance', () => {
    const win = janelaPrincipal()
    if (win) {
      if (win.isMinimized()) win.restore()
      win.focus()
    }
  })

  void app.whenReady().then(async () => {
    registrarIdentidade()

    // Nenhuma permissão do navegador (câmera, microfone, notificações...) por padrão.
    // Exceção: escrever na área de transferência, para o Ctrl+C do terminal copiar.
    // Ler continua negado: colar passa pelo evento de paste, que o usuário dispara.
    session.defaultSession.setPermissionRequestHandler((wc, permissao, callback) => {
      const doApp = isAppUrl(wc.getURL(), process.env.ELECTRON_RENDERER_URL)
      callback(doApp && permissao === 'clipboard-sanitized-write')
    })

    // O Kanban mora num SQLite na pasta de dados do app, só nesta máquina.
    const { novo } = abrirBanco(join(app.getPath('userData'), 'bigorna.db'))
    if (novo) {
      semearBoasVindas()
      // Só quem é novo vê a tela de conta ao abrir; quem já usava entra direto.
      if (servidorDaConta()) marcarBoasVindas()
    }
    semearPromptsIniciais()
    iniciarEvals(join(app.getPath('userData'), 'juiz'))

    // Sobe antes da janela: o primeiro terminal já nasce com o endereço do MCP.
    // Se falhar, o app abre do mesmo jeito e o Claude Code roda sem o Kanban.
    try {
      await iniciarServidorLocal()
    } catch (erro) {
      console.error('Não consegui iniciar o servidor local da Bigorna', erro)
    }

    registerIpc()
    createWindow()

    app.on('activate', () => {
      if (!janelaPrincipal()) createWindow()
    })
  })

  // Nenhuma janela pode criar <webview>.
  app.on('web-contents-created', (_event, contents) => {
    contents.on('will-attach-webview', (event) => event.preventDefault())
  })

  app.on('will-quit', () => {
    pararEvals()
    pararServidorLocal()
    fecharBanco()
  })

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit()
  })
}
