import { execFile } from 'node:child_process'
import { join } from 'node:path'
import type { CliDaAba } from '../shared/clisImagem'

/**
 * Qual CLI de IA está rodando numa aba: olha os processos que descendem do
 * shell da aba. Só o nome da CLI sai daqui; linhas de comando nunca vão ao renderer.
 */

export interface Processo {
  pid: number
  pai: number
  nome: string
  linha: string
}

function qualCli(p: Processo): CliDaAba | null {
  const nome = p.nome.toLowerCase().replace(/\.exe$/, '')
  const linha = p.linha.toLowerCase().replace(/\\/g, '/')
  if (nome === 'claude' || /@anthropic-ai\/claude-code|\/claude-code\/cli\.js/.test(linha)) return 'claude'
  if (nome === 'codex' || /@openai\/codex/.test(linha)) return 'codex'
  if (nome === 'gemini' || /@google\/gemini-cli|\/gemini-cli\//.test(linha)) return 'gemini'
  return null
}

/** A CLI mais funda na árvore abaixo do shell (a que está na frente, se uma abriu outra). */
export function cliNaArvore(processos: readonly Processo[], raiz: number): CliDaAba | null {
  const filhos = new Map<number, Processo[]>()
  for (const p of processos) {
    if (p.pid === p.pai) continue
    const lista = filhos.get(p.pai) ?? []
    lista.push(p)
    filhos.set(p.pai, lista)
  }
  let achada: { cli: CliDaAba; profundidade: number } | null = null
  const visitados = new Set<number>([raiz])
  const fila: { pid: number; profundidade: number }[] = [{ pid: raiz, profundidade: 0 }]
  while (fila.length) {
    const atual = fila.shift() as { pid: number; profundidade: number }
    for (const filho of filhos.get(atual.pid) ?? []) {
      if (visitados.has(filho.pid)) continue
      visitados.add(filho.pid)
      const profundidade = atual.profundidade + 1
      const cli = qualCli(filho)
      if (cli && (!achada || profundidade > achada.profundidade)) achada = { cli, profundidade }
      fila.push({ pid: filho.pid, profundidade })
    }
  }
  return achada?.cli ?? null
}

const CONSULTA =
  'Get-CimInstance Win32_Process | ForEach-Object { "$($_.ProcessId)`t$($_.ParentProcessId)`t$($_.Name)`t$($_.CommandLine)" }'

export function lerProcessos(): Promise<Processo[]> {
  if (process.platform !== 'win32') return Promise.resolve([])
  const powershell = join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe')
  return new Promise((ok) => {
    execFile(
      powershell,
      ['-NoProfile', '-NonInteractive', '-Command', CONSULTA],
      { windowsHide: true, timeout: 5000, maxBuffer: 16 * 1024 * 1024 },
      (erro, saida) => {
        if (erro) return ok([])
        const lidos: Processo[] = []
        for (const linha of saida.split(/\r?\n/)) {
          const [pid, pai, nome, ...resto] = linha.split('\t')
          if (!pid || !pai || !nome) continue
          lidos.push({ pid: Number(pid), pai: Number(pai), nome, linha: resto.join('\t') })
        }
        ok(lidos)
      }
    )
  })
}

export async function cliDaAba(pidDoShell: number): Promise<CliDaAba | null> {
  return cliNaArvore(await lerProcessos(), pidDoShell)
}
