import type { BrowserWindow } from 'electron'

/**
 * A janela principal do app. Com o pop-up de avisos existe uma segunda
 * janela, então "a primeira de getAllWindows()" deixou de ser garantia.
 */
let principal: BrowserWindow | null = null

export function definirJanelaPrincipal(janela: BrowserWindow): void {
  principal = janela
  janela.on('closed', () => {
    if (principal === janela) principal = null
  })
}

export function janelaPrincipal(): BrowserWindow | null {
  return principal && !principal.isDestroyed() ? principal : null
}
