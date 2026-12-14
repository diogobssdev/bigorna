/**
 * Contrato da ponte entre o renderer e o processo principal.
 * Tudo que o renderer pode pedir ao main passa por aqui. Adicionar um canal
 * novo exige: tipo aqui, handler validado no main e exposição no preload.
 */
export interface AppInfo {
  name: string
  version: string
  platform: string
}

/** Tamanho do terminal em células, medido pelo xterm.js no renderer. */
export interface TamanhoTerminal {
  cols: number
  rows: number
}

/** Sessão de terminal aberta pelo main. O renderer nunca escolhe o executável. */
export interface SessaoTerminal {
  id: number
  /** Nome amigável do shell, para a aba (ex.: "PowerShell 7"). */
  shell: string
}

export type Desinscrever = () => void

export interface TerminalApi {
  abrir: (tamanho: TamanhoTerminal) => Promise<SessaoTerminal>
  escrever: (id: number, dados: string) => void
  redimensionar: (id: number, tamanho: TamanhoTerminal) => void
  fechar: (id: number) => void
  aoReceber: (ouvinte: (id: number, dados: string) => void) => Desinscrever
  aoSair: (ouvinte: (id: number, codigo: number) => void) => Desinscrever
}

export interface BigornaApi {
  getAppInfo: () => Promise<AppInfo>
  terminal: TerminalApi
}

/** Nomes dos canais de IPC permitidos. Nenhum outro é exposto. */
export const IPC = {
  appInfo: 'app:info',
  terminalAbrir: 'terminal:abrir',
  terminalEscrever: 'terminal:escrever',
  terminalRedimensionar: 'terminal:redimensionar',
  terminalFechar: 'terminal:fechar',
  // main → renderer
  terminalDados: 'terminal:dados',
  terminalSaiu: 'terminal:saiu'
} as const

/** Limites que o main impõe a tudo que chega do renderer. */
export const LIMITES_TERMINAL = {
  colsMin: 2,
  colsMax: 500,
  rowsMin: 1,
  rowsMax: 300,
  /** Uma colagem grande ainda cabe; um despejo sem fim, não. */
  bytesPorEscrita: 256 * 1024,
  sessoesPorJanela: 8
} as const
