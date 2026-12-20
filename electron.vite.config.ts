import { resolve } from 'node:path'
import { defineConfig } from 'electron-vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  main: {},
  preload: {
    build: {
      rollupOptions: {
        // O pop-up de avisos tem um preload só dele, bem menor que o do app.
        input: {
          index: resolve('src/preload/index.ts'),
          aviso: resolve('src/preload/aviso.ts')
        }
      }
    }
  },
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
      assetsInlineLimit: 0,
      rollupOptions: {
        input: {
          index: resolve('src/renderer/index.html'),
          aviso: resolve('src/renderer/aviso.html')
        }
      }
    }
  }
})
