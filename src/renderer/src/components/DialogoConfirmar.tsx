import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'

interface DialogoConfirmarProps {
  aberto: boolean
  titulo: string
  children: React.ReactNode
  /** Texto do botão que confirma (diz o que vai acontecer, não "OK"). */
  confirmar: string
  /** Ação que mexe em arquivo: o botão fica na cor de perigo. */
  perigo?: boolean
  ocupado?: boolean
  onConfirmar: () => void
  onCancelar: () => void
}

/**
 * Pergunta antes de algo que mexe em arquivo ou no repositório. Esc e o
 * fundo cancelam; o foco começa em Cancelar, para Enter distraído não confirmar.
 */
export function DialogoConfirmar({
  aberto,
  titulo,
  children,
  confirmar,
  perigo = false,
  ocupado = false,
  onConfirmar,
  onCancelar
}: DialogoConfirmarProps): React.JSX.Element | null {
  const cancelarRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!aberto) return
    cancelarRef.current?.focus()
    const aoTeclar = (evento: KeyboardEvent): void => {
      if (evento.key === 'Escape') {
        // O painel de baixo também fecha com Esc: só este responde.
        evento.preventDefault()
        evento.stopPropagation()
        onCancelar()
      }
    }
    window.addEventListener('keydown', aoTeclar, true)
    return () => window.removeEventListener('keydown', aoTeclar, true)
  }, [aberto, onCancelar])

  if (!aberto) return null
  // Portal: a animação de entrada da tela usa transform, que prenderia o position: fixed.
  return createPortal(
    <div className="dialogo-fundo" data-sobrepoe onMouseDown={(e) => e.target === e.currentTarget && !ocupado && onCancelar()}>
      <div className="dialogo" role="alertdialog" aria-modal="true" aria-labelledby="dialogo-titulo">
        <h2 id="dialogo-titulo" className="dialogo-titulo">
          {titulo}
        </h2>
        <div className="dialogo-texto">{children}</div>
        <div className="dialogo-acoes">
          <button ref={cancelarRef} type="button" className="botao" onClick={onCancelar} disabled={ocupado}>
            Cancelar
          </button>
          <button type="button" className={perigo ? 'botao botao-perigo' : 'botao botao-brasa'} onClick={onConfirmar} disabled={ocupado}>
            {ocupado ? 'Um instante…' : confirmar}
          </button>
        </div>
      </div>
    </div>,
    document.body
  )
}
