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
