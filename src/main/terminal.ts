import { existsSync } from 'node:fs'
import { homedir } from 'node:os'
import { delimiter, join } from 'node:path'
import { app, ipcMain, webContents, type IpcMainEvent, type WebContents } from 'electron'
import { spawn, type IPty } from 'node-pty'
import { IPC, LIMITES_TERMINAL, type SessaoTerminal, type TamanhoTerminal } from '../shared/api'
import { assertTrustedSender } from './security'

interface Sessao {
  pty: IPty
  dono: number
  pendente: string
  agendado: NodeJS.Timeout | null
}

interface Shell {
  arquivo: string
  args: string[]
  nome: string
}

const sessoes = new Map<number, Sessao>()
const janelasObservadas = new Set<number>()
let proximoId = 1

// Junta a saída em lotes curtos: uma mensagem de IPC por pedaço do pty
// afoga o renderer quando o Claude Code redesenha a tela inteira.
const INTERVALO_LOTE_MS = 8

function acharNoPath(executavel: string): string | undefined {
  const pastas = (process.env.PATH ?? '').split(delimiter).filter(Boolean)
  for (const pasta of pastas) {
    const caminho = join(pasta, executavel)
    if (existsSync(caminho)) return caminho
  }
  return undefined
}

/** O main escolhe o shell. O renderer nunca diz o que executar. */
function escolherShell(): Shell {
  if (process.platform === 'win32') {
    const pwshPadrao = join(process.env.ProgramFiles ?? 'C:\\Program Files', 'PowerShell', '7', 'pwsh.exe')
    const pwsh = acharNoPath('pwsh.exe') ?? (existsSync(pwshPadrao) ? pwshPadrao : undefined)
    if (pwsh) return { arquivo: pwsh, args: ['-NoLogo'], nome: 'PowerShell 7' }

    const sistema = process.env.SystemRoot ?? 'C:\\Windows'
    return {
      arquivo: join(sistema, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe'),
      args: ['-NoLogo'],
      nome: 'Windows PowerShell'
    }
  }

  // Fora do Windows só para desenvolver o próprio app.
  const shell = process.env.SHELL || '/bin/bash'
  return { arquivo: shell, args: ['-l'], nome: shell.split('/').pop() ?? 'shell' }
}

/** Ambiente do shell sem as variáveis internas do Electron, que confundem o Node de lá. */
function ambienteDoShell(): Record<string, string> {
  const ambiente: Record<string, string> = {}
  for (const [chave, valor] of Object.entries(process.env)) {
    if (valor === undefined || chave.startsWith('ELECTRON_')) continue
    ambiente[chave] = valor
  }
  ambiente.COLORTERM = 'truecolor'
  ambiente.TERM_PROGRAM = 'Bigorna'
  ambiente.TERM_PROGRAM_VERSION = app.getVersion()
  return ambiente
}

function inteiroEntre(valor: unknown, min: number, max: number): number | undefined {
  return typeof valor === 'number' && Number.isInteger(valor) && valor >= min && valor <= max
    ? valor
    : undefined
}

function lerTamanho(valor: unknown): TamanhoTerminal | undefined {
  if (typeof valor !== 'object' || valor === null) return undefined
  const { cols, rows } = valor as Record<string, unknown>
  const colsOk = inteiroEntre(cols, LIMITES_TERMINAL.colsMin, LIMITES_TERMINAL.colsMax)
  const rowsOk = inteiroEntre(rows, LIMITES_TERMINAL.rowsMin, LIMITES_TERMINAL.rowsMax)
  if (colsOk === undefined || rowsOk === undefined) return undefined
  return { cols: colsOk, rows: rowsOk }
}

/** Para canais sem resposta: erro lançado aqui viraria exceção solta no main. */
function confiavel(event: IpcMainEvent): boolean {
  try {
    assertTrustedSender(event)
    return true
  } catch {
    return false
  }
}

/** Só a janela que abriu a sessão pode mexer nela. */
function sessaoDe(remetente: WebContents, id: unknown): Sessao | undefined {
  if (typeof id !== 'number') return undefined
  const sessao = sessoes.get(id)
  return sessao && sessao.dono === remetente.id ? sessao : undefined
}

function enviar(dono: number, canal: string, ...args: unknown[]): void {
  const destino = webContents.fromId(dono)
  if (destino && !destino.isDestroyed()) destino.send(canal, ...args)
}

function descarregar(id: number, sessao: Sessao): void {
  sessao.agendado = null
  if (!sessao.pendente) return
  enviar(sessao.dono, IPC.terminalDados, id, sessao.pendente)
  sessao.pendente = ''
}

function encerrar(id: number): void {
  const sessao = sessoes.get(id)
  if (!sessao) return
  sessoes.delete(id)
  if (sessao.agendado) clearTimeout(sessao.agendado)
  try {
    sessao.pty.kill()
  } catch {
    // O processo já tinha saído.
  }
}

function encerrarDaJanela(dono: number): void {
  for (const [id, sessao] of sessoes) if (sessao.dono === dono) encerrar(id)
}

/** Recarregar ou fechar a janela não pode deixar shell órfão rodando. */
function observarJanela(janela: WebContents): void {
  if (janelasObservadas.has(janela.id)) return
  janelasObservadas.add(janela.id)
  const dono = janela.id
  janela.on('did-start-navigation', (detalhes) => {
    if (detalhes.isMainFrame && !detalhes.isSameDocument) encerrarDaJanela(dono)
  })
  janela.once('destroyed', () => {
    encerrarDaJanela(dono)
    janelasObservadas.delete(dono)
  })
}

function abrir(janela: WebContents, tamanho: TamanhoTerminal): SessaoTerminal {
  const abertas = [...sessoes.values()].filter((s) => s.dono === janela.id).length
  if (abertas >= LIMITES_TERMINAL.sessoesPorJanela) {
    throw new Error('Limite de terminais abertos nesta janela')
  }

  const shell = escolherShell()
  const pty = spawn(shell.arquivo, shell.args, {
    name: 'xterm-256color',
    cols: tamanho.cols,
    rows: tamanho.rows,
    cwd: homedir(),
    env: ambienteDoShell()
  })

  const id = proximoId++
  const sessao: Sessao = { pty, dono: janela.id, pendente: '', agendado: null }
  sessoes.set(id, sessao)
  observarJanela(janela)

  pty.onData((dados) => {
    sessao.pendente += dados
    sessao.agendado ??= setTimeout(() => descarregar(id, sessao), INTERVALO_LOTE_MS)
  })

  pty.onExit(({ exitCode }) => {
    if (!sessoes.has(id)) return
    descarregar(id, sessao)
    sessoes.delete(id)
    enviar(sessao.dono, IPC.terminalSaiu, id, exitCode)
  })

  return { id, shell: shell.nome }
}

export function registrarTerminal(): void {
  ipcMain.handle(IPC.terminalAbrir, (event, tamanho: unknown): SessaoTerminal => {
    assertTrustedSender(event)
    const valido = lerTamanho(tamanho)
    if (!valido) throw new Error('Tamanho de terminal inválido')
    return abrir(event.sender, valido)
  })

  ipcMain.on(IPC.terminalEscrever, (event, id: unknown, dados: unknown) => {
    if (!confiavel(event)) return
    const sessao = sessaoDe(event.sender, id)
    if (!sessao || typeof dados !== 'string') return
    if (dados.length > LIMITES_TERMINAL.bytesPorEscrita) return
    sessao.pty.write(dados)
  })

  ipcMain.on(IPC.terminalRedimensionar, (event, id: unknown, tamanho: unknown) => {
    if (!confiavel(event)) return
    const sessao = sessaoDe(event.sender, id)
    const valido = lerTamanho(tamanho)
    if (sessao && valido) sessao.pty.resize(valido.cols, valido.rows)
  })

  ipcMain.on(IPC.terminalFechar, (event, id: unknown) => {
    if (confiavel(event) && sessaoDe(event.sender, id)) encerrar(id as number)
  })

  app.on('will-quit', () => {
    for (const id of [...sessoes.keys()]) encerrar(id)
  })
}
