/// <reference types="vite/client" />
import type { BigornaApi } from '../../shared/api'

declare global {
  interface Window {
    bigorna: BigornaApi
  }
}
