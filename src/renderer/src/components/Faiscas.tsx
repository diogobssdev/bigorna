import { useEffect } from 'react'
import { createPortal } from 'react-dom'

interface FaiscasProps {
  x: number
  y: number
  aoTerminar: () => void
}

const QUANTIDADE = 8

/**
 * A única animação festiva do app: faíscas âmbar saindo de onde o card foi
 * forjado. Some em cerca de 400 ms e não aparece com menos animação.
 */
export function Faiscas({ x, y, aoTerminar }: FaiscasProps): React.JSX.Element {
  useEffect(() => {
    const fim = window.setTimeout(aoTerminar, 480)
    return () => window.clearTimeout(fim)
  }, [aoTerminar])

  return createPortal(
    <div className="faiscas" style={{ left: x, top: y }} aria-hidden="true">
      {Array.from({ length: QUANTIDADE }, (_, i) => {
        const angulo = (360 / QUANTIDADE) * i + (i % 2 ? 12 : -8)
        const distancia = 22 + (i % 3) * 9
        return (
          <span
            key={i}
            className="faisca"
            style={{ '--angulo': `${angulo}deg`, '--distancia': `${distancia}px` } as React.CSSProperties}
          />
        )
      })}
    </div>,
    document.body
  )
}
