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

export interface BigornaApi {
  getAppInfo: () => Promise<AppInfo>
}

/** Nomes dos canais de IPC permitidos. Nenhum outro é exposto. */
export const IPC = {
  appInfo: 'app:info'
} as const
