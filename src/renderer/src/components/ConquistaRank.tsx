import { useEffect } from 'react'
import { createPortal } from 'react-dom'
import { proximoRank, type Rank } from '../../../shared/ranks'
import { BigornaHero } from './BigornaHero'

interface ConquistaRankProps {
  rank: Rank
  xp: number
  onFechar: () => void
}

// Direções das faíscas, fixas: nada de aleatório a cada render.
const FAISCAS = [
  [-90, -50],
  [-60, -80],
  [0, -95],
  [60, -80],
  [95, -45],
  [-110, 0],
  [110, 5],
  [-70, 40],
  [75, 35]
] as const

/** Comemoração curta ao subir de rank: a bigorna nova aparece com faíscas. Some sozinha. */
export function ConquistaRank({ rank, xp, onFechar }: ConquistaRankProps): React.JSX.Element {
  useEffect(() => {
    const tempo = window.setTimeout(onFechar, 4200)
    const aoTeclar = (evento: KeyboardEvent): void => {
      if (evento.key === 'Escape' || evento.key === 'Enter') onFechar()
    }
    window.addEventListener('keydown', aoTeclar)
    return () => {
      window.clearTimeout(tempo)
      window.removeEventListener('keydown', aoTeclar)
    }
  }, [onFechar])

  const proximo = proximoRank(xp)
  return createPortal(
    <div className="conquista-fundo" data-sobrepoe onClick={onFechar}>
      <div className="conquista" role="status" aria-live="polite">
        <div className="conquista-bigorna-faiscas" style={{ position: 'relative' }}>
          <BigornaHero skin={rank.id} estatica className="conquista-bigorna" />
          {FAISCAS.map(([dx, dy], i) => (
            <span
              key={i}
              className="conquista-faisca"
              style={{ '--dx': `${dx}px`, '--dy': `${dy}px`, animationDelay: `${200 + i * 30}ms` } as React.CSSProperties}
            />
          ))}
        </div>
        <h2>Rank {rank.nome}</h2>
        <p>
          Sua bigorna agora é de {rank.nome.toLowerCase()}.
          {proximo ? ` Próximo rank: ${proximo.nome}, com ${proximo.desde} XP.` : ' É o rank mais alto da oficina.'}
        </p>
      </div>
    </div>,
    document.body
  )
}
