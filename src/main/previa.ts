import { statSync } from 'node:fs'
import { dirname, isAbsolute, resolve, sep } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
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

/** file:// só da própria máquina: com host seria um compartilhamento de rede (\\servidor). */
function arquivoLocal(url: URL): boolean {
  return url.protocol === 'file:' && url.hostname === ''
}

/** "C:\pasta\pagina.html" (com ou sem aspas, como o Explorer copia) vira file:///C:/pasta/pagina.html. */
function caminhoParaUrl(texto: string): URL | null {
  const caminho = texto.replace(/^"(.*)"$/, '$1')
  if (caminho.startsWith('\\\\') || caminho.startsWith('//')) return null
  const absoluto = process.platform === 'win32' ? /^[a-zA-Z]:[\\/]/.test(caminho) : isAbsolute(caminho)
  return absoluto ? pathToFileURL(caminho) : null
}

/**
 * URL da página: http local sem usuário e senha, ou um arquivo deste disco
 * (caminho absoluto ou file:///).
 */
export function enderecoDePrevia(bruto: unknown): URL | null {
  if (typeof bruto !== 'string' || bruto.length > 2_000) return null
  const texto = bruto.trim()
  const doCaminho = caminhoParaUrl(texto)
  if (doCaminho) return doCaminho
  let url: URL
  try {
    url = new URL(texto)
  } catch {
    return null
  }
  if (arquivoLocal(url)) return url
  if (url.protocol !== 'http:' || !HOSTS_LOCAIS.has(url.hostname)) return null
  if (url.username || url.password) return null
  return url
}

/**
 * Pasta do arquivo que a pessoa abriu. Uma página do disco lê outros arquivos
 * com fetch (o Electron trata file:// como uma origem só), então tudo em file:
 * fica preso a esta pasta e às de dentro: o HTML carrega as próprias imagens,
 * mas não chega em C:\Users\voce\.ssh. null = nenhum arquivo liberado.
 */
let raizDeArquivos: string | null = null

function normalizar(caminho: string): string {
  const absoluto = resolve(caminho)
  return process.platform === 'win32' ? absoluto.toLowerCase() : absoluto
}

function dentroDaRaiz(url: URL): boolean {
  if (!raizDeArquivos || !arquivoLocal(url)) return false
  let caminho: string
  try {
    caminho = normalizar(fileURLToPath(url))
  } catch {
    return false
  }
  return caminho === raizDeArquivos || caminho.startsWith(raizDeArquivos.endsWith(sep) ? raizDeArquivos : raizDeArquivos + sep)
}

/** O arquivo pedido existe e é arquivo (pasta ou caminho quebrado dão aviso, não página de erro). */
function arquivoExiste(url: URL): boolean {
  try {
    return statSync(fileURLToPath(url)).isFile()
  } catch {
    return false
  }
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
  // Um HTML aberto do disco carrega as próprias imagens, CSS e scripts, só da
  // pasta dele. Nada sai da máquina: http só local, como antes.
  if (url.protocol === 'file:') return dentroDaRaiz(url)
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
  const destino = enderecoDePrevia(url)
  // Link entre arquivos vale dentro da pasta aberta; fora dela, só pelo campo de endereço.
  if (destino && (!arquivoLocal(destino) || dentroDaRaiz(destino))) return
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
      const dica = url.startsWith('file:') ? 'O arquivo ainda existe?' : 'O servidor está rodando?'
      avisar(p, { url, carregando: false, erro: `Não carregou (${descricao}). ${dica}` })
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
    if (!url) {
      throw new Error('A prévia abre endereços locais (http://localhost, 127.0.0.1 ou [::1]) ou o caminho de um arquivo deste computador')
    }
    if (arquivoLocal(url) && !arquivoExiste(url)) throw new Error(`Arquivo não encontrado: ${fileURLToPath(url)}`)
    raizDeArquivos = arquivoLocal(url) ? normalizar(dirname(fileURLToPath(url))) : null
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

