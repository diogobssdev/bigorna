export interface SerieBarras {
  chave: string
  rotulo: string
  /** Classe de cor do grafico (ver componentes.css): info, sucesso ou brasa. */
  tom: 'info' | 'sucesso' | 'brasa'
}

export interface GrupoBarras {
  chave: string
  rotulo: string
  /** Rótulo longo para o leitor de tela e o title. */
  descricao: string
  valores: Record<string, number>
  /** Dia que ainda não chegou: aparece apagado. */
  futuro?: boolean
  destaque?: boolean
}

interface GraficoBarrasProps {
  series: SerieBarras[]
  grupos: GrupoBarras[]
  titulo: string
}

const LARGURA = 960
const ALTURA = 240
const MARGEM = { topo: 12, direita: 8, baixo: 28, esquerda: 28 }

/** Barras agrupadas em SVG: uma cor por série, um grupo por dia ou semana. */
export function GraficoBarras({ series, grupos, titulo }: GraficoBarrasProps): React.JSX.Element {
  const maximo = Math.max(1, ...grupos.flatMap((g) => series.map((s) => g.valores[s.chave] ?? 0)))
  const areaLargura = LARGURA - MARGEM.esquerda - MARGEM.direita
  const areaAltura = ALTURA - MARGEM.topo - MARGEM.baixo
  const larguraGrupo = areaLargura / Math.max(grupos.length, 1)
  const folga = Math.min(10, larguraGrupo * 0.25)
  const larguraBarra = Math.max(2, (larguraGrupo - folga) / series.length - 1)
  const y = (v: number): number => MARGEM.topo + (1 - v / maximo) * areaAltura
  const marcas = [...new Set([0, Math.round(maximo / 2), maximo])]
  const salto = Math.ceil(grupos.length / 14)

  return (
    <svg className="grafico grafico-barras" viewBox={`0 0 ${LARGURA} ${ALTURA}`} role="img" aria-label={titulo}>
      {marcas.map((v) => (
        <g key={v}>
          <line className="grafico-grade" x1={MARGEM.esquerda} x2={LARGURA - MARGEM.direita} y1={y(v)} y2={y(v)} />
          <text className="grafico-rotulo" x={MARGEM.esquerda - 8} y={y(v)} textAnchor="end" dominantBaseline="middle">
            {v}
          </text>
        </g>
      ))}
      {grupos.map((g, i) => {
        const inicio = MARGEM.esquerda + i * larguraGrupo + folga / 2
        return (
          <g key={g.chave} className="grafico-grupo" data-futuro={g.futuro || undefined}>
            <title>{`${g.descricao}: ${series.map((s) => `${g.valores[s.chave] ?? 0} ${s.rotulo.toLowerCase()}`).join(', ')}`}</title>
            {g.destaque && (
              <rect className="grafico-destaque" x={inicio - folga / 2} y={MARGEM.topo} width={larguraGrupo} height={areaAltura} rx={6} />
            )}
            {series.map((s, n) => {
              const valor = g.valores[s.chave] ?? 0
              const altura = Math.max(valor > 0 ? 2 : 0, (valor / maximo) * areaAltura)
              return (
                <rect
                  key={s.chave}
                  className="grafico-barra"
                  data-tom={s.tom}
                  x={inicio + n * (larguraBarra + 1)}
                  y={MARGEM.topo + areaAltura - altura}
                  width={larguraBarra}
                  height={altura}
                  rx={Math.min(3, larguraBarra / 2)}
                />
              )
            })}
            {(i % salto === 0 || i === grupos.length - 1) && (
              <text className="grafico-rotulo" x={inicio + (larguraGrupo - folga) / 2} y={ALTURA - 8} textAnchor="middle" data-hoje={g.destaque || undefined}>
                {g.rotulo}
              </text>
            )}
          </g>
        )
      })}
    </svg>
  )
}
