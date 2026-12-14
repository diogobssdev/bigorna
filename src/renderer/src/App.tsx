import { useEffect, useState } from 'react'
import { Sidebar, type Tela } from './components/Sidebar'
import { Home } from './screens/Home'
import { Sprint } from './screens/Sprint'
import { Workspace } from './screens/Workspace'

const ATALHOS: Record<string, Tela> = { '1': 'home', '2': 'sprint', '3': 'workspace' }

export function App(): React.JSX.Element {
  const [tela, setTela] = useState<Tela>('home')
  const [versao, setVersao] = useState<string>()

  useEffect(() => {
    window.bigorna
      ?.getAppInfo()
      .then((info) => setVersao(info.version))
      .catch(() => setVersao(undefined))
  }, [])

  // Teclado primeiro: Ctrl+1, Ctrl+2 e Ctrl+3 trocam de tela.
  useEffect(() => {
    const aoTeclar = (evento: KeyboardEvent): void => {
      const destino = ATALHOS[evento.key]
      if (evento.ctrlKey && !evento.altKey && !evento.shiftKey && destino) {
        evento.preventDefault()
        setTela(destino)
      }
    }
    window.addEventListener('keydown', aoTeclar)
    return () => window.removeEventListener('keydown', aoTeclar)
  }, [])

  return (
    <div className="app">
      <Sidebar atual={tela} onNavegar={setTela} versao={versao} />
      {/* A key reinicia a animação de entrada a cada troca de tela. */}
      <main className="conteudo" key={tela} hidden={tela === 'workspace'}>
        {tela === 'home' && <Home />}
        {tela === 'sprint' && <Sprint />}
      </main>
      {/* O terminal nunca desmonta: sair da tela não pode matar a sessão do Claude.
          Voltar de display:none já reinicia a animação de entrada. */}
      <main className="conteudo conteudo-terminal" hidden={tela !== 'workspace'}>
        <Workspace ativo={tela === 'workspace'} />
      </main>
    </div>
  )
}
