/// <reference types="vite/client" />
import type { AvisoFlutuanteApi, BigornaApi } from '../../shared/api'

declare global {
  interface Window {
    bigorna: BigornaApi
    /** Só existe na página do pop-up de avisos (preload/aviso.ts). */
    bigornaAviso?: AvisoFlutuanteApi
  }
}
