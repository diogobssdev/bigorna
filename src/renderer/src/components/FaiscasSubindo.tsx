/** Faíscas subindo ao fundo de um bloco (o pai precisa de position: relative). */
export function FaiscasSubindo({ quantidade = 8 }: { quantidade?: number }): React.JSX.Element {
  return (
    <div className="mv-faiscas" aria-hidden="true">
      {Array.from({ length: quantidade }, (_, i) => (
        <i key={i} />
      ))}
    </div>
  )
}
