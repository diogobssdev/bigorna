import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource/inter/400.css'
import '@fontsource/inter/600.css'
import '@fontsource-variable/space-grotesk/wght.css'
import './styles/tokens.css'
import './styles/aviso.css'
import { AvisoFlutuante } from './components/AvisoFlutuante'

// Página do pop-up de avisos: janela própria, sem nada do resto do app.
const raiz = document.getElementById('root')
if (raiz) {
  createRoot(raiz).render(
    <StrictMode>
      <AvisoFlutuante />
    </StrictMode>
  )
}
