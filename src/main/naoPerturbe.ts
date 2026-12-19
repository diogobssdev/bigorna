import { execFile } from 'node:child_process'

/**
 * Se o Windows está aceitando notificações agora (SHQueryUserNotificationState).
 * O toast nativo o próprio Windows segura no Não Perturbe; o pop-up da
 * Bigorna é uma janela comum e precisa perguntar. Não há API no Electron,
 * então vai por um PowerShell curto (~0,5 s), com o resultado guardado.
 */

/** QUNS_ACCEPTS_NOTIFICATIONS: os outros estados (tela cheia, apresentação, horário silencioso) calam. */
const ACEITANDO = 5
const VALIDADE_MS = 30_000

const SCRIPT = `Add-Type -TypeDefinition 'using System; using System.Runtime.InteropServices; public static class EstadoAviso { [DllImport("shell32.dll")] public static extern int SHQueryUserNotificationState(out int estado); }'
$e = 0; [void][EstadoAviso]::SHQueryUserNotificationState([ref]$e); $e`

let guardado: { aceita: boolean; quando: number } | null = null
let pedido: Promise<boolean> | null = null

/** Lê o número que o PowerShell imprimiu. Sem resposta clara, deixa avisar (melhor do que perder o aviso). */
export function aceitaPeloEstado(saida: string): boolean {
  const estado = Number.parseInt(saida.trim(), 10)
  return !Number.isInteger(estado) || estado < 1 || estado > 7 ? true : estado === ACEITANDO
}

export function windowsAceitaAvisos(): Promise<boolean> {
  if (process.platform !== 'win32') return Promise.resolve(true)
  if (guardado && Date.now() - guardado.quando < VALIDADE_MS) return Promise.resolve(guardado.aceita)
  pedido ??= new Promise<boolean>((resolver) => {
    execFile(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', SCRIPT],
      { timeout: 5000, windowsHide: true },
      (erro, saida) => {
        const aceita = erro ? true : aceitaPeloEstado(saida)
        guardado = { aceita, quando: Date.now() }
        pedido = null
        resolver(aceita)
      }
    )
  })
  return pedido
}
