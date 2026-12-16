import type { MetricasSprint } from '../../../shared/api'
import { diaDoSprint, pct } from '../metricas'
import { GraficoBurndown } from './GraficoBurndown'
import { Icon } from './Icon'

interface ResumoSprintProps {
  metricas: MetricasSprint
  onAbrir: () => void
}

/** Uma linha no topo do Kanban: o pulso do sprint, sem tirar espaço do quadro. */
export function ResumoSprint({ metricas, onAbrir }: ResumoSprintProps): React.JSX.Element {
  const { resumo, sprint, hoje } = metricas
  const posicao = diaDoSprint(sprint.inicio, sprint.fim, hoje)
  const encerrado = hoje > sprint.fim
  return (
    <button type="button" className="resumo-sprint" onClick={onAbrir} title="Abrir as métricas do sprint">
      <span className="resumo-sprint-nome">
        <strong>{sprint.nome}</strong>
        <small>{encerrado ? 'encerrado' : `dia ${posicao.dia} de ${posicao.total}`}</small>
      </span>
      <span className="resumo-sprint-dado">
        <strong className="numero">{resumo.criadosSemana}</strong>
        <small>criados na semana</small>
      </span>
      <span className="resumo-sprint-dado">
        <strong className="numero">{resumo.emAndamento}</strong>
        <small>em andamento</small>
      </span>
      <span className="resumo-sprint-dado">
        <strong className="numero">{resumo.forjadosSemana}</strong>
        <small>forjados na semana</small>
      </span>
      <span className="resumo-sprint-dado">
        <strong className="numero">{pct(resumo.fracaoIa)}</strong>
        <small>criados pela IA</small>
      </span>
      <span className="resumo-sprint-burndown">
        <GraficoBurndown pontos={metricas.burndown} hoje={hoje} compacto />
        <small className="numero">
          {resumo.pontosRestantes}/{resumo.pontosTotal} pts
        </small>
      </span>
      <span className="resumo-sprint-ir" aria-hidden="true">
        Métricas <Icon nome="evolucao" tamanho={14} />
      </span>
    </button>
  )
}
