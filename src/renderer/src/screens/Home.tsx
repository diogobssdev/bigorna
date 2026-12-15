import { useMemo } from 'react'
import { Brasa } from '../components/Brasa'
import { Icon } from '../components/Icon'
import { Logo } from '../components/Logo'
import type { Tela } from '../components/Sidebar'
import { TopBar } from '../components/TopBar'
import { ROTULO_IA, estadoDoCard, limitesPorConta, quando, renovacao, resumoUso, useCards, useSessoesIa } from '../dados'
import { Ilustracao } from '../components/Ilustracao'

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
}

const SETE_DIAS = 7 * 24 * 60 * 60 * 1000

export function Home({ onVerCard, onComecar, onNavegar }: HomeProps): React.JSX.Element {
  const agora = new Date()
  const data = agora.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })
  const cards = useCards()
  const sessoes = useSessoesIa()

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

  const contas = limitesPorConta(sessoes)
  const emRevisao = (cards ?? []).filter((c) => c.coluna === 'Em revisão').length
  const tituloDe = (id: string | null): string => {
    if (!id) return 'Terminal livre'
    const card = cards?.find((c) => c.id === id)
    return card ? `${card.id} · ${card.titulo}` : id
  }

  return (
    <section className="tela">
      <TopBar titulo={saudacao(agora)} subtitulo={data} />

      <div className="hero">
        <div className="hero-brilho" aria-hidden="true" />
        <Logo size={72} />
        <div>
          <p className="hero-sobre">Bem-vindo à oficina</p>
          <h2 className="hero-titulo">Bigorna</h2>
          <p className="hero-texto">
            {forjadosSemana.length > 0
              ? `${forjadosSemana.length} ${forjadosSemana.length === 1 ? 'peça forjada' : 'peças forjadas'} nos últimos 7 dias.${emRevisao ? ` ${emRevisao} em revisão.` : ''}`
              : 'Onde o dev trabalha e se forja, de júnior a pleno.'}
          </p>
        </div>
      </div>

      <div className="home-colunas">
        <article className="painel">
          <header className="painel-cabecalho">
            <h3>Foco de hoje</h3>
            <span className="contador">{`${foco.length} de 3`}</span>
          </header>
          <ol className="foco">
            {foco.map((card, i) => {
              const estado = estadoDoCard(sessoes, card.id)
              return (
                <li key={card.id} className="foco-card">
                  <span className="foco-numero">{i + 1}</span>
                  <button type="button" className="foco-titulo" onClick={() => onVerCard(card.id)}>
                    <span className="kcard-id">{card.id}</span>
                    {card.titulo}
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

        <article className="painel">
          <header className="painel-cabecalho">
            <h3>Sessões de IA</h3>
            {sessoes.length > 0 && <span className="contador">{sessoes.length}</span>}
          </header>
          {sessoes.length === 0 ? (
            <p className="painel-vazio">Nenhum Claude Code aberto pela Bigorna agora.</p>
          ) : (
            <ul className="sessoes">
              {sessoes.map((s) => (
                <li key={s.terminalId}>
                  <Brasa
                    estado={s.estado === 'terminou' ? 'apagada' : s.estado}
                    rotulo={`${ROTULO_IA[s.estado]} · ${tituloDe(s.cardId)}`}
                  />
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
                    [`Limite de 5 horas${contas.length > 1 ? ` · ${limites.perfil}` : ''}`, limites.h5],
                    [`Limite de 7 dias${contas.length > 1 ? ` · ${limites.perfil}` : ''}`, limites.d7]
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
      </div>

      <h3 className="secao-titulo">Forjados na semana</h3>
      {forjadosSemana.length === 0 ? (
        <div className="vazio-ilustrado">
          <Ilustracao nome="bigorna-brasa" />
          <p className="painel-vazio">Quando um card chegar em Feito, ele aparece aqui.</p>
        </div>
      ) : (
        <div className="grade">
          {forjadosSemana.slice(0, 6).map((card) => (
            <button key={card.id} type="button" className="cartao cartao-botao" onClick={() => onVerCard(card.id)}>
              <span className="selo">Forjado {quando(card.concluidoEm ?? card.atualizadoEm)}</span>
              <h4>{card.titulo}</h4>
              <p>{card.stack.length ? card.stack.join(' · ') : card.id}</p>
            </button>
          ))}
        </div>
      )}
    </section>
  )
}
