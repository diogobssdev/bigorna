export interface ItemLegenda {
  chave: string
  rotulo: string
  tom: 'info' | 'sucesso' | 'brasa' | 'apagado'
  /** Linha tracejada (a ideal do burndown) em vez de um quadrado de cor. */
  tracejado?: boolean
}

/** Legenda das séries, fora do SVG para seguir a fonte e o tema da interface. */
export function LegendaGrafico({ series }: { series: ItemLegenda[] }): React.JSX.Element {
  return (
    <ul className="grafico-legenda">
      {series.map((s) => (
        <li key={s.chave}>
          <span className="grafico-legenda-cor" data-tom={s.tom} data-tracejado={s.tracejado || undefined} aria-hidden="true" />
          {s.rotulo}
        </li>
      ))}
    </ul>
  )
}
