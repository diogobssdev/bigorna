import { resolve } from 'node:path'
import { defineConfig } from 'electron-vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  main: {},
  preload: {},
  renderer: {
    resolve: {
      alias: {
        '@renderer': resolve('src/renderer/src')
      }
    },
    plugins: [react()],
    build: {
      // Fontes pequenas viravam data: URI e a CSP (font-src 'self') bloqueava.
      // Melhor servir tudo como arquivo do que afrouxar a CSP.
      assetsInlineLimit: 0
    }
  }
})
