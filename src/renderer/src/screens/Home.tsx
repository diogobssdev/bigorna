import { useCallback, useEffect, useMemo, useState } from 'react'
import { BigornaHero } from '../components/BigornaHero'
import { FaiscasSubindo } from '../components/FaiscasSubindo'
import { Icon } from '../components/Icon'
import { Ilustracao } from '../components/Ilustracao'
import type { Tela } from '../components/Sidebar'
import { TopBar } from '../components/TopBar'
import { ROTULO_IA, estadoDoCard, limitesPorConta, quando, renovacao, resumoUso, useCards, useEvolucao, useSessoesIa } from '../dados'
import { nivelDe } from '../evolucao'
import { ConquistaRank } from '../components/ConquistaRank'
import { AmbienteHero } from '../components/AmbienteHero'
import { temaDoMomento } from '../temas'
import { usePreferencias } from '../preferencias'
import { ehIdRank, rankDe, skinEfetiva, subiuDeRank, type Rank } from '../../../shared/ranks'

const CHAVE_RANK_VISTO = 'bigorna.rank.visto'

function saudacao(agora: Date): string {
  const hora = agora.getHours()
  if (hora < 5) return 'Boa madrugada'
  if (hora < 12) return 'Bom dia'
  if (hora < 18) return 'Boa tarde'
  return 'Boa noite'
}

interface HomeProps {
  onVerCard: (cardId: string) => void
  onComecar: (cardId: string, perfilId: string | null) => void
  onNavegar: (tela: Tela) => void
  onFoco: () => void
}

const SETE_DIAS = 7 * 24 * 60 * 60 * 1000
/** Circunferência do anel de XP (r = 50). */
const ANEL = 2 * Math.PI * 50

function plural(n: number, um: string, varios: string): string {
  return `${n} ${n === 1 ? um : varios}`
}

export function Home({ onVerCard, onComecar, onNavegar, onFoco }: HomeProps): React.JSX.Element {
  const agora = new Date()
  const data = agora.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })
  const cards = useCards()
  const sessoes = useSessoesIa()
  const evolucao = useEvolucao()

  // Foco de hoje: o que já está em andamento primeiro, depois o topo do A fazer.
  const foco = useMemo(() => {
    const lista = cards ?? []
    return [...lista.filter((c) => c.coluna === 'Em progresso'), ...lista.filter((c) => c.coluna === 'A fazer')].slice(0, 3)
  }, [cards])

  const forjadosSemana = useMemo(
    () =>
      (cards ?? [])
        .filter((c) => c.coluna === 'Feito' && c.concluidoEm && Date.now() - new Date(c.concluidoEm).getTime() < SETE_DIAS)
        .sort((a, b) => (b.concluidoEm ?? '').localeCompare(a.concluidoEm ?? '')),
    [cards]
  )

  // XP de cada card forjado: a linha do XP é acumulada, então é a diferença para o ponto anterior.
  const xpPorCard = useMemo(() => {
    const mapa = new Map<string, number>()
    let anterior = 0
    for (const ponto of evolucao?.linhaXp ?? []) {
      mapa.set(ponto.cardId, ponto.xp - anterior)
      anterior = ponto.xp
    }
    return mapa
  }, [evolucao])

  const contas = limitesPorConta(sessoes)
  const trabalhando = sessoes.filter((s) => s.estado === 'trabalhando').length
  const xp = evolucao?.xpTotal ?? 0
  const nivel = nivelDe(xp)
  const { skinBigorna, temasAutomaticos, temaVisual } = usePreferencias()
  const ambiente = temaDoMomento({ automaticos: temasAutomaticos, fixo: temaVisual })?.ambiente ?? 'nenhum'
  const skin = skinEfetiva(skinBigorna, xp)
  // Subiu de rank desde a última Home: comemora uma vez e lembra o rank visto.
  const [conquista, setConquista] = useState<Rank | null>(null)
  useEffect(() => {
    if (!evolucao) return
    const visto = localStorage.getItem(CHAVE_RANK_VISTO)
    const novo = subiuDeRank(ehIdRank(visto) ? visto : null, evolucao.xpTotal)
    localStorage.setItem(CHAVE_RANK_VISTO, rankDe(evolucao.xpTotal).id)
    if (novo) setConquista(novo)
  }, [evolucao])
  const fecharConquista = useCallback(() => setConquista(null), [])
  const alvoXp = nivel.proximo?.desde ?? xp
  const continuar = foco[0] ?? null
  const tituloDe = (id: string | null): string => {
    if (!id) return 'Terminal livre'
    const card = cards?.find((c) => c.id === id)
    return card ? `${card.id} · ${card.titulo}` : id
  }

  const resumoDoDia = [
    plural(foco.length, 'card no foco', 'cards no foco'),
    trabalhando ? plural(trabalhando, 'IA trabalhando', 'IAs trabalhando') : null,
    plural(forjadosSemana.length, 'forjado na semana', 'forjados na semana')
  ]
    .filter(Boolean)
    .join(', ')

  return (
    <section className="tela">
      <TopBar titulo={saudacao(agora)} sobre={data}>
        <button type="button" className="botao-fantasma" onClick={onFoco}>
          <Icon nome="relogio" tamanho={16} />
          Modo foco
          <kbd>Ctrl Shift F</kbd>
        </button>
      </TopBar>

      <div className="hero mv-rise mv-d1">
        <div className="hero-brilho mv-brilho" aria-hidden="true" />
        <AmbienteHero ambiente={ambiente} />
        {(ambiente === 'nenhum' || ambiente === 'lava') && <FaiscasSubindo />}
        <div className="hero-corpo">
          <p className="hero-sobre">Bem-vindo à oficina</p>
          <h2 className="hero-titulo">
            Forje o dia,
            <br />
            um card por vez.
          </h2>
          <p className="hero-texto">
            {`${resumoDoDia}.`} {continuar ? 'O Claude Code já sabe por onde começar.' : 'Escolha um card da sprint para começar.'}
          </p>
          <div className="hero-acoes">
            {continuar && (
              <button type="button" className="botao-forja" onClick={() => onComecar(continuar.id, continuar.perfilId)}>
                <Icon nome="terminal" tamanho={18} />
                {`Continuar ${continuar.id}`}
              </button>
            )}
            <button type="button" className="botao-contorno" onClick={() => onNavegar('sprint')}>
              Abrir sprint
            </button>
          </div>
        </div>
        <BigornaHero skin={skin} />
      </div>

      <div className="home-colunas">
        <article className="painel mv-rise mv-d3 mv-lift">
          <header className="painel-cabecalho">
            <h3>Foco de hoje</h3>
            <span className="contador">{`${foco.length} de 3`}</span>
          </header>
          <ol className="foco">
            {foco.map((card, i) => {
              const estado = estadoDoCard(sessoes, card.id)
              return (
                <li key={card.id} className="foco-card mv-linha">
                  <span className="foco-numero">{i + 1}</span>
                  <button type="button" className="foco-titulo" onClick={() => onVerCard(card.id)}>
                    <span className="kcard-id">{card.id}</span>
                    <span className="foco-nome">{card.titulo}</span>
                  </button>
                  {estado ? (
                    <span className="brasa-ponto" data-estado={estado === 'terminou' ? 'apagada' : estado} title={ROTULO_IA[estado]} />
                  ) : (
                    <button
                      type="button"
                      className="icone-botao"
                      onClick={() => onComecar(card.id, card.perfilId)}
                      aria-label={`Começar ${card.id} no terminal`}
                      title="Começar no terminal"
                    >
                      <Icon nome="play" tamanho={14} />
                    </button>
                  )}
                </li>
              )
            })}
            {Array.from({ length: 3 - foco.length }, (_, i) => (
              <li key={`vazio-${i}`} className="foco-vazio">
                <span className="foco-numero">{foco.length + i + 1}</span>
                <button type="button" className="link-discreto" onClick={() => onNavegar('sprint')}>
                  Escolha um card da sprint
                </button>
              </li>
            ))}
          </ol>
        </article>

        <article className="painel mv-rise mv-d4 mv-lift">
          <header className="painel-cabecalho">
            <h3>Sessões de IA</h3>
            <span className="contador contador-neutro">{sessoes.length === 1 ? '1 aberta' : `${sessoes.length} abertas`}</span>
          </header>
          {sessoes.length === 0 ? (
            <p className="painel-vazio">Nenhum Claude Code aberto pela Bigorna agora.</p>
          ) : (
            <ul className="sessoes">
              {sessoes.map((s) => (
                <li key={s.terminalId}>
                  <span className="brasa-ponto" data-estado={s.estado === 'terminou' ? 'apagada' : s.estado} aria-hidden="true" />
                  <span className="sessao-texto">
                    <b>{ROTULO_IA[s.estado]}</b>
                    {` · ${tituloDe(s.cardId)}`}
                  </span>
                  <span className="sessao-desde">
                    {resumoUso(s.uso) ? `${resumoUso(s.uso)} · ` : ''}
                    {quando(s.desde)}
                  </span>
                </li>
              ))}
            </ul>
          )}
          {contas.length > 0 && (
            <div className="limites" aria-label="Limites da conta do Claude">
              {contas.flatMap((limites) =>
                (
                  [
                    [`Limite de 5 h${contas.length > 1 ? ` · ${limites.perfil}` : ''}`, limites.h5],
                    [`Semana${contas.length > 1 ? ` · ${limites.perfil}` : ''}`, limites.d7]
                  ] as const
                ).map(([rotulo, limite]) =>
                  limite ? (
                    <div key={rotulo} className="limite">
                      <span>{rotulo}</span>
                      <span className="numero">
                        {Math.round(limite.pct)}% {renovacao(limite.renovaEm) && `· ${renovacao(limite.renovaEm)}`}
                      </span>
                      <div className="medidor" aria-hidden="true">
                        <span data-passou={limite.pct >= 80 || undefined} style={{ transform: `scaleX(${limite.pct / 100})` }} />
                      </div>
                    </div>
                  ) : null
                )
              )}
              <p className="dica">Da conta inteira, segundo o próprio Claude Code. Estimativa.</p>
            </div>
          )}
        </article>

        <button type="button" className="painel home-xp mv-rise mv-d5 mv-lift" onClick={() => onNavegar('evolucao')}>
          <div className="home-xp-anel">
            <svg viewBox="0 0 120 120" width="132" height="132" aria-hidden="true">
              <circle cx="60" cy="60" r="50" fill="none" className="home-xp-trilho" strokeWidth="10" />
              {nivel.progresso > 0 && (
              <circle
                className="mv-traco home-xp-progresso"
                cx="60"
                cy="60"
                r="50"
                fill="none"
                strokeWidth="10"
                strokeLinecap="round"
                transform="rotate(-90 60 60)"
                style={{ '--len': ANEL * nivel.progresso, strokeDasharray: `${ANEL * nivel.progresso} 400` } as React.CSSProperties}
              />
              )}
            </svg>
            <div className="home-xp-numero">
              <span>{xp}</span>
              <small>{nivel.proximo ? `de ${alvoXp} XP` : 'XP'}</small>
            </div>
          </div>
          <div className="home-xp-texto">
            <span className="hero-sobre">Nível na oficina</span>
            <span className="home-xp-nivel">{nivel.nome}</span>
            <span className="home-xp-falta">
              {nivel.proximo ? `Faltam ${nivel.proximo.desde - xp} XP para ${nivel.proximo.nome}.` : 'Topo da trilha.'}{' '}
              {`${plural(forjadosSemana.length, 'card forjado', 'cards forjados')} nesta semana.`}
            </span>
          </div>
        </button>
      </div>

      <section className="mv-rise mv-d6">
        <div className="secao-cabecalho">
          <h3 className="secao-titulo">Forjados na semana</h3>
          <button type="button" className="link-discreto link-brasa" onClick={() => onNavegar('diario')}>
            Ver diário →
          </button>
        </div>
        {forjadosSemana.length === 0 ? (
          <div className="vazio-ilustrado">
            <Ilustracao nome="bigorna-brasa" />
            <p className="painel-vazio">Quando um card chegar em Feito, ele aparece aqui.</p>
          </div>
        ) : (
          <div className="grade">
            {forjadosSemana.slice(0, 8).map((card, i) => (
              <button
                key={card.id}
                type="button"
                className={`cartao cartao-botao mv-pop mv-d${Math.min(i + 6, 10)}`}
                onClick={() => onVerCard(card.id)}
              >
                <span className="selo selo-forjado">
                  <Icon nome="check" tamanho={12} />
                  {`Forjado ${quando(card.concluidoEm ?? card.atualizadoEm)}`}
                </span>
                <h4>{card.titulo}</h4>
                <span className="cartao-rodape">
                  <span className="etiqueta">{card.stack[0] ?? card.id}</span>
                  {xpPorCard.has(card.id) && <span className="cartao-xp">{`+${xpPorCard.get(card.id)} XP`}</span>}
                </span>
              </button>
            ))}
          </div>
        )}
      </section>
      {conquista && <ConquistaRank rank={conquista} xp={xp} onFechar={fecharConquista} />}
    </section>
  )
}
