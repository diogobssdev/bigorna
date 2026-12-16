import type { PontoXp } from '../../../shared/api'
import { NIVEIS, dataCurta } from '../evolucao'

interface GraficoXpProps {
  linha: PontoXp[]
}

const LARGURA = 640
const ALTURA = 300
const M = { topo: 20, direita: 20, baixo: 28, esquerda: 40 }
const DIA_MS = 24 * 60 * 60 * 1000

/**
 * XP acumulado no tempo, em degraus: cada card forjado sobe a linha. As linhas
 * tracejadas são os níveis da oficina, e o losango marca o dia em que você
 * subiu de nível.
 */
export function GraficoXp({ linha }: GraficoXpProps): React.JSX.Element {
  const agora = Date.now()
  const inicio = Math.min(new Date(linha[0].data).getTime(), agora - 14 * DIA_MS)
  const xpFinal = linha[linha.length - 1].xp
  const proximo = NIVEIS.find((n) => n.desde > xpFinal)
  // O teto mostra o próximo nível: a meta fica à vista.
  const teto = Math.max(proximo?.desde ?? xpFinal * 1.15, xpFinal * 1.1, 50)
  const x = (t: number): number => M.esquerda + ((t - inicio) / Math.max(agora - inicio, 1)) * (LARGURA - M.esquerda - M.direita)
  const y = (xp: number): number => M.topo + (1 - xp / teto) * (ALTURA - M.topo - M.baixo)

  // Degraus: horizontal até o próximo card, depois sobe.
  let caminho = `M${x(inicio).toFixed(1)},${y(0).toFixed(1)}`
  for (const p of linha) {
    const t = new Date(p.data).getTime()
    caminho += ` H${x(t).toFixed(1)} V${y(p.xp).toFixed(1)}`
  }
  caminho += ` H${x(agora).toFixed(1)}`
  const area = `${caminho} V${y(0).toFixed(1)} H${x(inicio).toFixed(1)} Z`

  const niveis = NIVEIS.filter((n) => n.desde > 0 && n.desde <= teto)
  const subidas: { nivel: string; ponto: PontoXp }[] = []
  for (const n of niveis) {
    const ponto = linha.find((p) => p.xp >= n.desde)
    if (ponto) subidas.push({ nivel: n.nome, ponto })
  }

  // Rótulos do eixo X: começo, meio e hoje.
  const marcasX = [inicio, inicio + (agora - inicio) / 2, agora]

  return (
    <svg
      className="grafico grafico-xp"
      viewBox={`0 0 ${LARGURA} ${ALTURA}`}
      role="img"
      aria-label={`XP acumulado: ${xpFinal} XP em ${linha.length} cards forjados${subidas.length ? `; subiu para ${subidas.map((s) => s.nivel).join(', ')}` : ''}.`}
    >
      <defs>
        <linearGradient id="xp-area" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" className="grafico-gradiente-topo" />
          <stop offset="100%" className="grafico-gradiente-base" />
        </linearGradient>
      </defs>
      <line className="grafico-grade" x1={M.esquerda} x2={LARGURA - M.direita} y1={y(0)} y2={y(0)} />
      {niveis.map((n) => (
        <g key={n.nome}>
          <line className="xp-nivel" data-alcancado={xpFinal >= n.desde || undefined} x1={M.esquerda} x2={LARGURA - M.direita} y1={y(n.desde)} y2={y(n.desde)} />
          <text className="grafico-rotulo xp-nivel-nome" data-alcancado={xpFinal >= n.desde || undefined} x={M.esquerda + 6} y={y(n.desde) - 6}>
            {n.nome} · {n.desde}
          </text>
        </g>
      ))}
      {marcasX.map((t, i) => (
        <text key={i} className="grafico-rotulo" x={x(t)} y={ALTURA - 8} textAnchor={i === 0 ? 'start' : i === 2 ? 'end' : 'middle'}>
          {i === 2 ? 'hoje' : dataCurta(new Date(t).toISOString())}
        </text>
      ))}
      <path className="grafico-area" d={area} fill="url(#xp-area)" />
      <path className="grafico-linha" d={caminho} />
      {linha.map((p) => (
        <circle key={p.cardId} className="xp-card" cx={x(new Date(p.data).getTime())} cy={y(p.xp)} r={2.5}>
          <title>{`${p.cardId} · ${dataCurta(p.data)} · ${p.xp} XP`}</title>
        </circle>
      ))}
      {subidas.map(({ nivel, ponto }) => {
        const cx = x(new Date(ponto.data).getTime())
        const cy = y(ponto.xp)
        return (
          <g key={nivel} className="xp-subida">
            <rect x={cx - 6} y={cy - 6} width={12} height={12} transform={`rotate(45 ${cx} ${cy})`} rx={2} />
            <title>{`Virou ${nivel} em ${dataCurta(ponto.data)} (${ponto.cardId})`}</title>
          </g>
        )
      })}
      <text className="xp-total" x={x(agora) - 4} y={y(xpFinal) - 10} textAnchor="end">
        {xpFinal} XP
      </text>
    </svg>
  )
}
