import { contextBridge, ipcRenderer } from 'electron'
import { IPC, type BigornaApi } from '../shared/api'

// Expõe só funções específicas. Nunca expor ipcRenderer inteiro.
const api: BigornaApi = {
  getAppInfo: () => ipcRenderer.invoke(IPC.appInfo)
}

contextBridge.exposeInMainWorld('bigorna', api)
