import { Icon } from './Icon'

interface TopBarProps {
  titulo: string
  subtitulo?: string
}

/** Evento interno: qualquer tela pode pedir a paleta sem conhecer o App. */
export const EVENTO_PALETA = 'bigorna:paleta'

/** Cabeçalho de cada tela, com o atalho da paleta de comandos. */
export function TopBar({ titulo, subtitulo }: TopBarProps): React.JSX.Element {
  return (
    <header className="topbar">
      <div>
        <h1 className="tela-titulo">{titulo}</h1>
        {subtitulo && <p className="tela-subtitulo">{subtitulo}</p>}
      </div>
      <button
        type="button"
        className="paleta"
        title="Paleta de comandos (Ctrl+K)"
        onClick={() => window.dispatchEvent(new Event(EVENTO_PALETA))}
      >
        <Icon nome="busca" tamanho={16} />
        <span>Buscar ou executar</span>
        <kbd>Ctrl K</kbd>
      </button>
    </header>
  )
}
