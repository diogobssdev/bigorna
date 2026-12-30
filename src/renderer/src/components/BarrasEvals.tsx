import { evalsPorDia, type EvalResumo } from '../../../shared/evals'

interface BarrasEvalsProps {
  evals: readonly EvalResumo[]
  dias: number
}

/** Aprovados e reprovados por dia, empilhados. */
export function BarrasEvals({ evals, dias }: BarrasEvalsProps): React.JSX.Element {
  const serie = evalsPorDia(evals, dias)
  const maior = Math.max(1, ...serie.map((d) => d.numeros.aprovados + d.numeros.reprovados))
  return (
    <span className="evals-barras" role="img" aria-label={`Respostas aprovadas e reprovadas por dia, nos últimos ${dias} dias`}>
      {serie.map(({ dia, numeros }) => {
        const [, mes, d] = dia.split('-')
        return (
          <span key={dia} className="evals-barra" title={`${d}/${mes}: ${numeros.aprovados} aprovadas, ${numeros.reprovados} reprovadas`}>
            <span data-tipo="reprovado" style={{ height: `${(numeros.reprovados / maior) * 100}%` }} />
            <span data-tipo="aprovado" style={{ height: `${(numeros.aprovados / maior) * 100}%` }} />
          </span>
        )
      })}
    </span>
  )
}
