import { TopBar } from '../components/TopBar'

const COLUNAS = ['A fazer', 'Em progresso', 'Em revisão', 'Feito']

/** Placeholder do Kanban. Cards e arrastar e soltar chegam na Fase 1. */
export function Sprint(): React.JSX.Element {
  return (
    <section className="tela">
      <TopBar titulo="Sprint" subtitulo="O Kanban que o Claude Code lê e move chega na Fase 1." />
      <div className="kanban">
        {COLUNAS.map((coluna) => (
          <div key={coluna} className="coluna">
            <header className="coluna-cabecalho">
              <h2>{coluna}</h2>
              <span className="contador">0</span>
            </header>
            <div className="coluna-vazia">
              {coluna === 'Feito' ? 'Nada forjado ainda' : 'Nenhum card ainda'}
            </div>
          </div>
        ))}
      </div>
    </section>
  )
}
