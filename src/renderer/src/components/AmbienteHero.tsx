import type { Ambiente } from '../../../shared/temas'

interface AmbienteHeroProps {
  ambiente: Ambiente
}

const QUANTIDADE: Record<Exclude<Ambiente, 'nenhum'>, number> = {
  lava: 9,
  neve: 26,
  fogos: 4,
  morcegos: 5,
  ovos: 6,
  coracoes: 14
}

/** Espalha sem sorteio: a mesma posição a cada render (e nada de layout pulando). */
function espalhar(i: number, passo: number, deslocamento = 0): number {
  return (i * passo + deslocamento) % 100
}

function Particula({ ambiente, i }: { ambiente: Exclude<Ambiente, 'nenhum'>; i: number }): React.JSX.Element {
  const estilo = {
    '--x': `${espalhar(i, 37, 7)}%`,
    '--y': `${espalhar(i, 53, 11)}%`,
    '--atraso': `${-((i * 1.7) % 9).toFixed(2)}s`,
    '--duracao': `${7 + (i % 5) * 1.6}s`,
    '--escala': `${0.6 + (i % 4) * 0.25}`
  } as React.CSSProperties

  switch (ambiente) {
    case 'morcegos':
      return (
        <svg className="ambiente-p" style={estilo} viewBox="0 0 40 16" width="40" height="16">
          <path d="M20 6c-2-3-6-5-10-4 2 1 3 3 2 5-3-2-7-2-12 1 4 0 7 2 8 5 2-2 5-3 8-2 1-1 3-2 4-2s3 1 4 2c3-1 6 0 8 2 1-3 4-5 8-5-5-3-9-3-12-1-1-2 0-4 2-5-4-1-8 1-10 4z" />
        </svg>
      )
    case 'coracoes':
      return (
        <svg className="ambiente-p" style={estilo} viewBox="0 0 24 22" width="18" height="16">
          <path d="M12 21C5 15 1 11.5 1 7a5.5 5.5 0 0 1 11-1 5.5 5.5 0 0 1 11 1c0 4.5-4 8-11 14z" />
        </svg>
      )
    case 'ovos':
      return (
        <svg className="ambiente-p" style={estilo} data-cor={i % 3} viewBox="0 0 30 38" width="26" height="33">
          <ellipse cx="15" cy="20" rx="13" ry="17" className="ovo-casca" />
          <path d="M3 18q6-5 12 0t12 0" className="ovo-faixa" />
          <path d="M4 26q5 4 11 0t11 0" className="ovo-faixa" />
        </svg>
      )
    case 'fogos':
      return (
        <span className="ambiente-p" style={estilo} data-cor={i % 3}>
          {Array.from({ length: 12 }, (_, raio) => (
            <i key={raio} style={{ '--angulo': `${raio * 30}deg` } as React.CSSProperties} />
          ))}
        </span>
      )
    default:
      return <span className="ambiente-p" style={estilo} />
  }
}

/**
 * Ambientação do tema no fundo do hero. Decorativa: sem eventos, fora da
 * leitura de tela, e parada (mas visível) com menos movimento.
 */
export function AmbienteHero({ ambiente }: AmbienteHeroProps): React.JSX.Element | null {
  if (ambiente === 'nenhum') return null
  return (
    <div className={`ambiente ambiente-${ambiente}`} aria-hidden="true">
      {ambiente === 'morcegos' && <span className="ambiente-lua" />}
      {ambiente === 'lava' && <span className="ambiente-lava-brilho" />}
      {Array.from({ length: QUANTIDADE[ambiente] }, (_, i) => (
        <Particula key={i} ambiente={ambiente} i={i} />
      ))}
    </div>
  )
}
