interface TopBarProps {
  titulo: string
  subtitulo?: string
  /** Linha pequena acima do título (a data, na Home). */
  sobre?: string
  /** Ações à direita do título (botões da tela). */
  children?: React.ReactNode
}

/** Evento interno: qualquer tela pode pedir a paleta sem conhecer o App. */
export const EVENTO_PALETA = 'bigorna:paleta'

/** Cabeçalho de cada tela. A busca (Ctrl+K) mora na barra lateral. */
export function TopBar({ titulo, subtitulo, sobre, children }: TopBarProps): React.JSX.Element {
  return (
    <header className="topbar">
      <div>
        {sobre && <p className="tela-sobre">{sobre}</p>}
        <h1 className="tela-titulo">{titulo}</h1>
        {subtitulo && <p className="tela-subtitulo">{subtitulo}</p>}
      </div>
      {children && <div className="topbar-acoes">{children}</div>}
    </header>
  )
}
