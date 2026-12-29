import { useState } from 'react'
import type { Autor, MetricasSprint, NovoSprint as DadosNovoSprint } from '../../../shared/api'
import { diaCurto, diaDoSprint, duracao, inicialDaSemana, pct } from '../metricas'
import { GraficoBarras, type GrupoBarras, type SerieBarras } from './GraficoBarras'
import { GraficoBurndown } from './GraficoBurndown'
import { Icon } from './Icon'
import { Ilustracao } from './Ilustracao'
import { LegendaGrafico } from './LegendaGrafico'
import { NovoSprint } from './NovoSprint'

interface PainelMetricasProps {
  metricas: MetricasSprint
  /** A aba aberta é de um projeto (que pode ter o próprio sprint). */
  deProjeto: boolean
  onNovoSprint: (novo: DadosNovoSprint) => Promise<void>
  onVerCard: (cardId: string) => void
}

const SERIES: SerieBarras[] = [
  { chave: 'criados', rotulo: 'Criados', tom: 'info' },
  { chave: 'emAndamento', rotulo: 'Em andamento', tom: 'brasa' },
  { chave: 'forjados', rotulo: 'Forjados', tom: 'sucesso' }
]

const AUTOR: Record<Autor, string> = { voce: 'Você', ia: 'IA', sistema: 'Bigorna' }

/** Quantos cards a lista de origem mostra antes do "ver todos". */
const CARDS_VISIVEIS = 8

/** A aba Métricas do Sprint: burndown, ritmo, tempo por coluna e quem criou cada card. */
export function PainelMetricas({ metricas, deProjeto, onNovoSprint, onVerCard }: PainelMetricasProps): React.JSX.Element {
  const [periodo, setPeriodo] = useState<'dia' | 'semana'>('dia')
  const [todos, setTodos] = useState(false)
  const { sprint, hoje, resumo } = metricas
  const posicao = diaDoSprint(sprint.inicio, sprint.fim, hoje)
  const encerrado = hoje > sprint.fim

  const grupos: GrupoBarras[] =
    periodo === 'dia'
      ? metricas.dias.map((d) => ({
          chave: d.dia,
          rotulo: `${inicialDaSemana(d.dia)} ${Number(d.dia.slice(8))}`,
          descricao: diaCurto(d.dia),
          valores: { criados: d.criados, emAndamento: d.emAndamento, forjados: d.forjados },
          futuro: d.dia > hoje,
          destaque: d.dia === hoje
        }))
      : metricas.semanas.map((s, i) => ({
          chave: s.inicio,
          rotulo: i === metricas.semanas.length - 1 ? 'esta' : diaCurto(s.inicio),
          descricao: `Semana de ${diaCurto(s.inicio)}`,
          valores: { criados: s.criados, emAndamento: s.emAndamento, forjados: s.forjados },
          destaque: i === metricas.semanas.length - 1
        }))

  const maiorTempo = Math.max(1, ...metricas.tempoPorColuna.map((t) => t.mediaHoras ?? 0))
  const contagem = { voce: 0, ia: 0, sistema: 0 } satisfies Record<Autor, number>
  for (const c of metricas.cards) contagem[c.autor] += 1
  const totalCards = metricas.cards.length
  const queimado = resumo.pontosTotal ? (resumo.pontosTotal - resumo.pontosRestantes) / resumo.pontosTotal : 0

  return (
    <div className="metricas">
      <div className="hero metricas-hero">
        <div className="hero-brilho" aria-hidden="true" />
        <div className="metricas-sprint">
          <p className="hero-sobre">{encerrado ? 'Sprint encerrado' : `Dia ${posicao.dia} de ${posicao.total}`}</p>
          <h2 className="hero-titulo">{sprint.nome}</h2>
          <p className="hero-texto">
            {diaCurto(sprint.inicio)} → {diaCurto(sprint.fim)}
            {sprint.id === 'padrao' && ' · duas semanas a partir desta segunda, até você começar um sprint'}
            {deProjeto && sprint.projetoId === null && sprint.id !== 'padrao' && ' · sprint geral, até este projeto ter o seu'}
          </p>
          <div className="medidor medidor-grande" aria-label={`${pct(queimado)} dos pontos forjados`} role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(queimado * 100)}>
            <span style={{ transform: `scaleX(${queimado})` }} />
          </div>
          <NovoSprint onCriar={onNovoSprint} destacar={encerrado} />
        </div>
        <dl className="metricas-numeros">
          <div>
            <dt>Pontos abertos</dt>
            <dd>
              <span className="numero">{resumo.pontosRestantes}</span>
              <small>de {resumo.pontosTotal}</small>
            </dd>
          </div>
          <div>
            <dt>Forjados na semana</dt>
            <dd className="numero">{resumo.forjadosSemana}</dd>
          </div>
          <div>
            <dt>Em andamento</dt>
            <dd className="numero">{resumo.emAndamento}</dd>
          </div>
          <div>
            <dt>Criados pela IA</dt>
            <dd className="numero">{pct(resumo.fracaoIa)}</dd>
          </div>
        </dl>
      </div>

      <div className="metricas-grade">
        <article className="painel metricas-largo">
          <header className="painel-cabecalho">
            <h3>Burndown</h3>
            <span className="dica">P vale 1 ponto, M vale 2 e G vale 3</span>
          </header>
          {resumo.pontosTotal === 0 ? (
            <div className="vazio-ilustrado">
              <Ilustracao nome="forja" />
              <p className="painel-vazio">Nenhum card neste sprint ainda. Crie um no Quadro ou peça ao Claude Code.</p>
            </div>
          ) : (
            <>
              <GraficoBurndown pontos={metricas.burndown} hoje={hoje} />
              <LegendaGrafico
                series={[
                  { chave: 'restante', rotulo: 'Pontos abertos', tom: 'brasa' },
                  { chave: 'escopo', rotulo: 'Escopo', tom: 'info' },
                  { chave: 'ideal', rotulo: 'Ritmo ideal', tom: 'apagado', tracejado: true }
                ]}
              />
            </>
          )}
        </article>

        <article className="painel metricas-largo">
          <header className="painel-cabecalho">
            <h3>Ritmo</h3>
            <div className="segmentado" role="group" aria-label="Agrupar por">
              <button type="button" aria-pressed={periodo === 'dia'} onClick={() => setPeriodo('dia')}>
                Dias do sprint
              </button>
              <button type="button" aria-pressed={periodo === 'semana'} onClick={() => setPeriodo('semana')}>
                8 semanas
              </button>
            </div>
          </header>
          <GraficoBarras
            series={SERIES}
            grupos={grupos}
            titulo={periodo === 'dia' ? 'Cards criados, em andamento e forjados em cada dia do sprint' : 'Cards criados, em andamento e forjados nas últimas 8 semanas'}
          />
          <LegendaGrafico series={SERIES} />
        </article>

        <article className="painel">
          <header className="painel-cabecalho">
            <h3>Tempo médio em cada coluna</h3>
          </header>
          <ul className="metricas-tempos">
            {metricas.tempoPorColuna.map((t) => (
              <li key={t.coluna}>
                <span className="metricas-tempo-coluna">{t.coluna}</span>
                <div className="medidor">
                  <span style={{ transform: `scaleX(${(t.mediaHoras ?? 0) / maiorTempo})` }} />
                </div>
                <span className="metricas-tempo-valor numero" title={`${t.amostras} ${t.amostras === 1 ? 'passagem' : 'passagens'}`}>
                  {t.mediaHoras === null ? 'sem dado' : duracao(t.mediaHoras)}
                </span>
              </li>
            ))}
          </ul>
          <p className="dica">Conta quando o card sai da coluna. Card parado ainda não entra na média.</p>
        </article>

        <article className="painel">
          <header className="painel-cabecalho">
            <h3>Quem criou</h3>
            <span className="contador">{totalCards}</span>
          </header>
          {totalCards === 0 ? (
            <p className="painel-vazio">Sem cards neste sprint.</p>
          ) : (
            <>
              <div className="metricas-origem" aria-hidden="true">
                {(['voce', 'ia', 'sistema'] as const).map((autor) =>
                  contagem[autor] ? <span key={autor} data-autor={autor} style={{ flexGrow: contagem[autor] }} /> : null
                )}
              </div>
              <ul className="metricas-origem-legenda">
                {(['voce', 'ia', 'sistema'] as const).map((autor) =>
                  contagem[autor] ? (
                    <li key={autor}>
                      <span className="metricas-autor-ponto" data-autor={autor} aria-hidden="true" />
                      {AUTOR[autor]} <span className="numero">{contagem[autor]}</span>
                    </li>
                  ) : null
                )}
              </ul>
              <ul className="metricas-cards">
                {(todos ? metricas.cards : metricas.cards.slice(0, CARDS_VISIVEIS)).map((c) => (
                  <li key={c.id}>
                    <button type="button" className="metricas-card" onClick={() => onVerCard(c.id)}>
                      <span className="kcard-id">{c.id}</span>
                      <span className="metricas-card-titulo">{c.titulo}</span>
                      <span className="metricas-autor" data-autor={c.autor}>
                        {c.autor === 'ia' && <Icon nome="raio" tamanho={12} />}
                        {AUTOR[c.autor]}
                      </span>
                      <span className="chip">{c.coluna}</span>
                    </button>
                  </li>
                ))}
              </ul>
              {metricas.cards.length > CARDS_VISIVEIS && (
                <button type="button" className="botao botao-fantasma" onClick={() => setTodos((t) => !t)}>
                  {todos ? 'Mostrar menos' : `Ver todos os ${metricas.cards.length}`}
                </button>
              )}
            </>
          )}
        </article>
      </div>
    </div>
  )
}
