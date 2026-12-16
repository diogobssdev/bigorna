import type { PontoBurndown } from '../../../shared/api'
import { diaCurto } from '../metricas'

interface GraficoBurndownProps {
  pontos: PontoBurndown[]
  hoje: string
  /** Versão mini do topo do Kanban: só a linha da brasa e a ideal, sem eixos. */
  compacto?: boolean
}

const LARGURA = 960
const ALTURA = 280
const MARGEM = { topo: 28, direita: 16, baixo: 28, esquerda: 32 }

/**
 * Burndown em SVG puro: pontos que faltam (brasa), escopo (azul, sobe quando
 * entra card) e a linha ideal tracejada. Os dias que não chegaram ficam vazios.
 */
export function GraficoBurndown({ pontos, hoje, compacto = false }: GraficoBurndownProps): React.JSX.Element {
  const largura = compacto ? 160 : LARGURA
  const altura = compacto ? 40 : ALTURA
  const m = compacto ? { topo: 4, direita: 4, baixo: 4, esquerda: 4 } : MARGEM
  const maximo = Math.max(1, ...pontos.map((p) => Math.max(p.escopo ?? 0, p.ideal)))
  const passos = Math.max(pontos.length - 1, 1)
  const x = (i: number): number => m.esquerda + (i / passos) * (largura - m.esquerda - m.direita)
  const y = (v: number): number => m.topo + (1 - v / maximo) * (altura - m.topo - m.baixo)

  const medidos = pontos.map((p, i) => ({ ...p, i })).filter((p) => p.restante !== null)
  const linha = (valor: (p: PontoBurndown) => number | null): string =>
    medidos.map((p, n) => `${n === 0 ? 'M' : 'L'}${x(p.i).toFixed(1)},${y(valor(p) ?? 0).toFixed(1)}`).join(' ')
  const restante = linha((p) => p.restante)
  const area = medidos.length
    ? `${restante} L${x(medidos[medidos.length - 1].i).toFixed(1)},${y(0)} L${x(medidos[0].i).toFixed(1)},${y(0)} Z`
    : ''
  const ideal = pontos.map((p, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)},${y(p.ideal).toFixed(1)}`).join(' ')
  const indiceHoje = pontos.findIndex((p) => p.dia === hoje)
  const ultimo = medidos[medidos.length - 1]

  // Marcas do eixo Y: 0, metade e o topo, em pontos inteiros.
  const marcasY = [...new Set([0, Math.round(maximo / 2), Math.round(maximo)])]
  // No eixo X, no máximo 7 rótulos para não embolar em sprints longos.
  const salto = Math.ceil(pontos.length / 7)

  const descricao = ultimo
    ? `Burndown: ${ultimo.restante} de ${ultimo.escopo} pontos ainda abertos; a linha ideal termina em zero no último dia.`
    : 'Burndown: o sprint ainda não começou.'

  return (
    <svg
      className="grafico grafico-burndown"
      data-compacto={compacto || undefined}
      viewBox={`0 0 ${largura} ${altura}`}
      role="img"
      aria-label={descricao}
      preserveAspectRatio={compacto ? 'none' : 'xMidYMid meet'}
    >
      <defs>
        <linearGradient id={compacto ? 'bd-area-mini' : 'bd-area'} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" className="grafico-gradiente-topo" />
          <stop offset="100%" className="grafico-gradiente-base" />
        </linearGradient>
      </defs>

      {!compacto &&
        marcasY.map((v) => (
          <g key={v}>
            <line className="grafico-grade" x1={m.esquerda} x2={largura - m.direita} y1={y(v)} y2={y(v)} />
            <text className="grafico-rotulo" x={m.esquerda - 8} y={y(v)} textAnchor="end" dominantBaseline="middle">
              {v}
            </text>
          </g>
        ))}

      {!compacto &&
        pontos.map((p, i) =>
          i % salto === 0 || i === pontos.length - 1 ? (
            <text key={p.dia} className="grafico-rotulo" x={x(i)} y={altura - 8} textAnchor="middle" data-hoje={p.dia === hoje || undefined}>
              {diaCurto(p.dia)}
            </text>
          ) : null
        )}

      {!compacto && indiceHoje >= 0 && (
        <g>
          <line className="grafico-hoje" x1={x(indiceHoje)} x2={x(indiceHoje)} y1={m.topo} y2={altura - m.baixo} />
          <text className="grafico-rotulo grafico-rotulo-hoje" x={x(indiceHoje)} y={m.topo - 14} textAnchor="middle">
            hoje
          </text>
        </g>
      )}

      <path className="grafico-ideal" d={ideal} />
      {area && <path className="grafico-area" d={area} fill={`url(#${compacto ? 'bd-area-mini' : 'bd-area'})`} />}
      {!compacto && medidos.length > 0 && <path className="grafico-escopo" d={linha((p) => p.escopo)} />}
      {medidos.length > 0 && <path className="grafico-linha" d={restante} />}

      {!compacto &&
        medidos.map((p) => (
          <circle key={p.dia} className="grafico-ponto" cx={x(p.i)} cy={y(p.restante ?? 0)} r={p.i === ultimo?.i ? 5 : 3}>
            <title>{`${diaCurto(p.dia)}: ${p.restante} de ${p.escopo} pontos abertos`}</title>
          </circle>
        ))}
      {compacto && ultimo && <circle className="grafico-ponto" cx={x(ultimo.i)} cy={y(ultimo.restante ?? 0)} r={3} />}
    </svg>
  )
}
