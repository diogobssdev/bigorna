import { Icon } from './Icon'

interface TopBarProps {
  titulo: string
  subtitulo?: string
}

/** Cabeçalho de cada tela, com o atalho da paleta de comandos (chega na Fase 2). */
export function TopBar({ titulo, subtitulo }: TopBarProps): React.JSX.Element {
  return (
    <header className="topbar">
      <div>
        <h1 className="tela-titulo">{titulo}</h1>
        {subtitulo && <p className="tela-subtitulo">{subtitulo}</p>}
      </div>
      <button type="button" className="paleta" disabled title="Paleta de comandos (em breve)">
        <Icon nome="busca" tamanho={16} />
        <span>Buscar ou executar</span>
        <kbd>Ctrl K</kbd>
      </button>
    </header>
  )
}
