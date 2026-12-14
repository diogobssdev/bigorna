import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron'
import { IPC, type BigornaApi } from '../shared/api'

// Expõe só funções específicas. Nunca expor ipcRenderer inteiro, e os
// ouvintes nunca recebem o objeto do evento (ele carrega o ipcRenderer).
const api: BigornaApi = {
  getAppInfo: () => ipcRenderer.invoke(IPC.appInfo),
  terminal: {
    abrir: (tamanho) => ipcRenderer.invoke(IPC.terminalAbrir, tamanho),
    escrever: (id, dados) => ipcRenderer.send(IPC.terminalEscrever, id, dados),
    redimensionar: (id, tamanho) => ipcRenderer.send(IPC.terminalRedimensionar, id, tamanho),
    fechar: (id) => ipcRenderer.send(IPC.terminalFechar, id),
    aoReceber: (ouvinte) => {
      const repassar = (_evento: IpcRendererEvent, id: number, dados: string): void =>
        ouvinte(id, dados)
      ipcRenderer.on(IPC.terminalDados, repassar)
      return () => ipcRenderer.removeListener(IPC.terminalDados, repassar)
    },
    aoSair: (ouvinte) => {
      const repassar = (_evento: IpcRendererEvent, id: number, codigo: number): void =>
        ouvinte(id, codigo)
      ipcRenderer.on(IPC.terminalSaiu, repassar)
      return () => ipcRenderer.removeListener(IPC.terminalSaiu, repassar)
    }
  }
}

contextBridge.exposeInMainWorld('bigorna', api)
