/**
 * Diz se uma URL pertence ao próprio app: o servidor do Vite em dev
 * (mesma origem de ELECTRON_RENDERER_URL) ou um arquivo local empacotado.
 */
export function isAppUrl(url: string, devServerUrl?: string): boolean {
  let parsed: URL
  try {
    parsed = new URL(url)
  } catch {
    return false
  }

  if (parsed.protocol === 'file:') return true

  if (devServerUrl) {
    try {
      return parsed.origin === new URL(devServerUrl).origin
    } catch {
      return false
    }
  }

  return false
}

/** O mínimo que precisamos de um evento de IPC para saber de onde ele veio. */
interface EventoIpc {
  senderFrame: { url: string } | null
}

/** Só aceita IPC vindo de páginas do próprio app. Lança erro se não for. */
export function assertTrustedSender(event: EventoIpc): void {
  const url = event.senderFrame?.url ?? ''
  if (!isAppUrl(url, process.env.ELECTRON_RENDERER_URL)) {
    throw new Error(`IPC recusado de origem não confiável: ${url}`)
  }
}
