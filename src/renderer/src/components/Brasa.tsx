export type EstadoBrasa = 'trabalhando' | 'esperando' | 'apagada'

interface BrasaProps {
  estado: EstadoBrasa
  rotulo: string
}

/** Ponto de status da IA: brasa que respira enquanto trabalha e apaga ao terminar. */
export function Brasa({ estado, rotulo }: BrasaProps): React.JSX.Element {
  return (
    <span className="brasa" data-estado={estado}>
      <span className="brasa-ponto" aria-hidden="true" />
      <span>{rotulo}</span>
    </span>
  )
}
