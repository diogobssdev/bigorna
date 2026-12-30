import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource/inter/400.css'
import '@fontsource/inter/500.css'
import '@fontsource/inter/600.css'
import '@fontsource/inter/700.css'
import '@fontsource/jetbrains-mono/400.css'
import '@fontsource/jetbrains-mono/500.css'
import '@fontsource-variable/space-grotesk/wght.css'
import './styles/tokens.css'
import './styles/global.css'
import './styles/componentes.css'
import './styles/movimento.css'
import './styles/skins.css'
import './styles/ambientes.css'
import './styles/evals.css'
import './styles/oficina.css'
import { Raiz } from './Raiz'
import { aplicarAparencia, sincronizarAvisos } from './preferencias'

// Antes do primeiro desenho: sem piscar o tema escuro para quem usa o claro.
aplicarAparencia()
sincronizarAvisos()

// Arquivo solto fora de um alvo (terminal, prévia) não faz nada: o padrão do
// Chromium seria abrir o arquivo no lugar do app. Quem aceita o arquivo chama
// preventDefault antes, e aqui fica só o resto.
window.addEventListener('dragover', (evento) => {
  if (evento.defaultPrevented || !evento.dataTransfer) return
  evento.preventDefault()
  evento.dataTransfer.dropEffect = 'none'
})
window.addEventListener('drop', (evento) => evento.preventDefault())

const root = document.getElementById('root')
if (!root) throw new Error('Elemento #root não encontrado')

createRoot(root).render(
  <StrictMode>
    <Raiz />
  </StrictMode>
)
