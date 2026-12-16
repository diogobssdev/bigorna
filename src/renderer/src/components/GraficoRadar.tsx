import type { EixoRadar } from '../../../shared/api'

interface GraficoRadarProps {
  eixos: EixoRadar[]
}

const LARGURA = 480
const ALTURA = 360
const CX = LARGURA / 2
const CY = ALTURA / 2
const RAIO = 112

/**
 * Radar das competências: o contorno tracejado é a meta de pleno (todas as
 * metas cobertas), a área de brasa é você hoje e a linha fina é você há 30
 * dias. Eixo sem amostra fica no centro, marcado como "poucos dados".
 */
export function GraficoRadar({ eixos }: GraficoRadarProps): React.JSX.Element {
  const n = eixos.length
  const angulo = (i: number): number => -Math.PI / 2 + (i * 2 * Math.PI) / n
  const ponto = (i: number, nota: number): [number, number] => [
    CX + Math.cos(angulo(i)) * RAIO * nota,
    CY + Math.sin(angulo(i)) * RAIO * nota
  ]
  const poligono = (notas: number[]): string => notas.map((v, i) => ponto(i, v).map((c) => c.toFixed(1)).join(',')).join(' ')
  const agora = eixos.map((e) => e.agora ?? 0)
  const temAntes = eixos.some((e) => e.antes !== null) && eixos.some((e) => (e.antes ?? 0) !== (e.agora ?? 0))

  const descricao = eixos
    .map((e) => `${e.nome}: ${e.agora === null ? 'poucos dados' : `${Math.round(e.agora * 100)}% das metas`}`)
    .join('; ')

  return (
    <svg className="grafico grafico-radar" viewBox={`0 0 ${LARGURA} ${ALTURA}`} role="img" aria-label={`Radar das competências. ${descricao}.`}>
      {[0.25, 0.5, 0.75].map((nivel) => (
        <polygon key={nivel} className="radar-anel" points={poligono(eixos.map(() => nivel))} />
      ))}
      {eixos.map((e, i) => {
        const [x, y] = ponto(i, 1)
        return <line key={e.id} className="radar-raio" x1={CX} y1={CY} x2={x} y2={y} />
      })}
      <polygon className="radar-meta" points={poligono(eixos.map(() => 1))} />
      {temAntes && <polygon className="radar-antes" points={poligono(eixos.map((e) => e.antes ?? 0))} />}
      <polygon className="radar-agora" points={poligono(agora)} />
      {eixos.map((e, i) => {
        const [x, y] = ponto(i, e.agora ?? 0)
        return (
          <circle key={e.id} className="radar-ponto" data-sem-dados={e.agora === null || undefined} cx={x} cy={y} r={4}>
            <title>{e.agora === null ? `${e.nome}: poucos dados` : `${e.nome}: ${Math.round(e.agora * 100)}% das metas de pleno`}</title>
          </circle>
        )
      })}
      {eixos.map((e, i) => {
        const [x, y] = ponto(i, 1.28)
        const ancora = Math.abs(x - CX) < 4 ? 'middle' : x > CX ? 'start' : 'end'
        return (
          <g key={e.id}>
            <text className="radar-nome" x={x} y={y - 6} textAnchor={ancora}>
              {e.nome}
            </text>
            <text className="radar-valor" x={x} y={y + 12} textAnchor={ancora} data-sem-dados={e.agora === null || undefined}>
              {e.agora === null ? 'poucos dados' : `${Math.round(e.agora * 100)}%`}
            </text>
          </g>
        )
      })}
    </svg>
  )
}
