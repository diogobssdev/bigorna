import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron'
import type { AvisoFlutuanteApi, AvisoNaTela } from '../shared/api'

// Só tipos de shared/api: importar código dali faria o build separar um
// chunk comum, e preload em sandbox não consegue dar require nele. Os nomes
// dos canais repetem IPC.avisoMostrar e IPC.avisoAgir (o teste confere).
export const CANAL_MOSTRAR = 'aviso:mostrar'
export const CANAL_AGIR = 'aviso:agir'

// Preload do pop-up de avisos: só recebe o texto e devolve o clique.
// Nada do resto da Bigorna (terminal, Kanban, arquivos) chega a esta página.
const api: AvisoFlutuanteApi = {
  aoMostrar: (ouvinte) => {
    const repassar = (_evento: IpcRendererEvent, aviso: AvisoNaTela): void => ouvinte(aviso)
    ipcRenderer.on(CANAL_MOSTRAR, repassar)
    return () => ipcRenderer.removeListener(CANAL_MOSTRAR, repassar)
  },
  agir: (acao) => ipcRenderer.send(CANAL_AGIR, acao)
}

contextBridge.exposeInMainWorld('bigornaAviso', api)
