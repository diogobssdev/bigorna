import { useEffect, useMemo, useState } from 'react'
import type { DiaDeTrabalho } from '../../../shared/api'
import { Icon } from '../components/Icon'
import { TopBar } from '../components/TopBar'
import { mensagemDeErro, useCards } from '../dados'
import { cardsDoDia, dataLocal, plural, rascunhoDaily, rotuloDia, somarDias } from '../diario'
import { Ilustracao } from '../components/Ilustracao'

interface DiarioProps {
  onVerCard: (cardId: string) => void
}

const DIAS_DA_SEMANA = ['DOM', 'SEG', 'TER', 'QUA', 'QUI', 'SEX', 'SÁB']

function diaDaSemana(data: string): string {
  return DIAS_DA_SEMANA[new Date(`${data}T12:00`).getDay()]
}

/** O dia em cards e commits, e um rascunho da daily que só sai daqui se você copiar. */
export function Diario({ onVerCard }: DiarioProps): React.JSX.Element {
  const hoje = dataLocal()
  const cards = useCards()
  const [data, setData] = useState(hoje)
  const [dia, setDia] = useState<DiaDeTrabalho | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  // null = segue o gerado; texto = você editou e ele fica até trocar de dia.
  const [editado, setEditado] = useState<string | null>(null)
  const [copiado, setCopiado] = useState(false)

  useEffect(() => {
    let vivo = true
    const carregar = (): void => {
      window.bigorna.diario
        .dia(data)
        .then((lido) => {
          if (!vivo) return
          setDia(lido)
          setErro(null)
        })
        .catch((e: unknown) => vivo && setErro(mensagemDeErro(e)))
    }
    carregar()
    const parar = window.bigorna.kanban.aoMudar(carregar)
    return () => {
      vivo = false
      parar()
    }
  }, [data])

  const doDia = useMemo(() => (dia ? cardsDoDia(dia.eventos) : []), [dia])
  const gerado = useMemo(() => (dia && cards ? rascunhoDaily(dia, cards, hoje) : ''), [dia, cards, hoje])
  const rascunho = editado ?? gerado
  // Semana de segunda a domingo do dia escolhido.
  const semana = useMemo(() => {
    const deSegunda = (new Date(`${data}T12:00`).getDay() + 6) % 7
    const segunda = somarDias(data, -deSegunda)
    return Array.from({ length: 7 }, (_, i) => somarDias(segunda, i))
  }, [data])

  const irPara = (nova: string): void => {
    setData(nova)
    setDia(null)
    setEditado(null)
    setCopiado(false)
  }

  const copiar = (): void => {
    navigator.clipboard
      .writeText(rascunho)
      .then(() => {
        setCopiado(true)
        setErro(null)
      })
      .catch(() => setErro('Não consegui copiar. Selecione o texto e use Ctrl+C.'))
  }

  return (
    <section className="tela">
      <TopBar titulo="Diário de bordo" subtitulo="O dia em cards e commits. Nada sai da máquina sozinho." />

      <div className="diario-semana mv-rise mv-d1" role="group" aria-label="Escolher o dia">
        <button type="button" className="icone-botao" onClick={() => irPara(somarDias(data, -7))} aria-label="Semana anterior" title="Semana anterior">
          ‹
        </button>
        {semana.map((d) => (
          <button
            key={d}
            type="button"
            className="diario-dia-botao"
            aria-pressed={d === data}
            disabled={d > hoje}
            onClick={() => irPara(d)}
            title={rotuloDia(d, hoje)}
          >
            <span className="diario-dia-semana">{diaDaSemana(d)}</span>
            <span className="diario-dia-numero">{Number(d.slice(8))}</span>
            {d === hoje && <span className="diario-dia-hoje">hoje</span>}
          </button>
        ))}
        <button
          type="button"
          className="icone-botao"
          onClick={() => irPara(somarDias(data, 7) > hoje ? hoje : somarDias(data, 7))}
          disabled={semana[6] >= hoje}
          aria-label="Próxima semana"
          title="Próxima semana"
        >
          ›
        </button>
      </div>

      {erro && (
        <p className="aviso" role="alert">
          {erro}
        </p>
      )}

      <div className="diario-grade">
        <div className="diario-coluna">
          <article className="painel mv-rise mv-d3">
            <header className="painel-cabecalho">
              <h3>Cards do dia</h3>
              <span className="numero diario-rotulo">{rotuloDia(data, hoje)}</span>
            </header>
            {!dia ? null : doDia.length === 0 ? (
              <div className="vazio-ilustrado">
                <Ilustracao nome="livro" />
                <p className="painel-vazio">Nenhum card mexido neste dia.</p>
              </div>
            ) : (
              <ul className="diario-cards">
                {doDia.map((card, i) => {
                  const coluna = card.movidoPara ?? card.coluna
                  return (
                    <li key={card.id} className={`mv-rise mv-d${Math.min(i + 4, 10)}`}>
                      <button type="button" className="diario-card mv-linha" data-coluna={coluna} onClick={() => onVerCard(card.id)}>
                        <span className="diario-card-icone" aria-hidden="true">
                          <span />
                        </span>
                        <span className="diario-card-texto">
                          <span className="diario-card-titulo">{card.titulo}</span>
                          <span className="diario-card-sub">
                            {`${card.id} · ${coluna === 'Feito' ? 'forjado' : coluna.toLowerCase()}`}
                            {' · '}
                            {[
                              card.subtarefasFeitas && plural(card.subtarefasFeitas, 'subtarefa concluída', 'subtarefas concluídas'),
                              card.comandos && plural(card.comandos, 'comando', 'comandos'),
                              card.arquivos && plural(card.arquivos, 'arquivo editado', 'arquivos editados'),
                              card.mensagens.length && plural(card.mensagens.length, 'comentário', 'comentários')
                            ]
                              .filter(Boolean)
                              .join(' · ') || (card.criado ? 'criado neste dia' : 'só mudanças no card')}
                          </span>
                        </span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            )}
          </article>

          <article className="painel mv-rise mv-d5">
            <header className="painel-cabecalho">
              <h3>Seus commits</h3>
              <span className="numero diario-rotulo">{dia?.commits.length ?? 0}</span>
            </header>
            {dia && dia.commits.length === 0 && <p className="painel-vazio">Nenhum commit seu neste dia nos projetos cadastrados.</p>}
            {dia && dia.commits.length > 0 && (
              <ol className="diario-commits">
                {dia.commits.map((c, i) => (
                  <li key={`${c.projeto}-${c.hash}`}>
                    <span className="diario-commit-fio" aria-hidden="true">
                      <span className={`mv-pop mv-d${Math.min(i + 5, 10)}`} />
                    </span>
                    <span className="diario-commit-texto">
                      <span>{c.assunto}</span>
                      <small>{`${c.hash} · ${c.projeto}`}</small>
                    </span>
                  </li>
                ))}
              </ol>
            )}
            {dia && dia.semGit.length > 0 && (
              <p className="dica">
                Sem commits lidos de {dia.semGit.join(', ')}: a pasta não é um repositório git ou falta o user.email no git.
              </p>
            )}
          </article>
        </div>

        <article className="painel diario-rascunho mv-rise mv-d4">
          <div className="hero-brilho diario-brilho mv-brilho" aria-hidden="true" />
          <header className="painel-cabecalho">
            <h3>Rascunho da daily</h3>
            <span className="contador">{editado !== null ? 'editado' : 'gerado agora'}</span>
          </header>
          <label className="dica" htmlFor="diario-texto">
            Montado dos eventos dos cards e do git. Edite à vontade antes de colar onde quiser.
          </label>
          <textarea
            id="diario-texto"
            className="diario-texto"
            value={rascunho}
            onChange={(e) => {
              setEditado(e.target.value)
              setCopiado(false)
            }}
            spellCheck
          />
          <div className="diario-acoes">
            <button type="button" className="botao-forja diario-copiar" onClick={copiar} disabled={!rascunho}>
              <Icon nome={copiado ? 'check' : 'contexto'} tamanho={16} />
              {copiado ? 'Copiado' : 'Copiar para a daily'}
            </button>
            <button type="button" className="botao-contorno" onClick={() => setEditado(null)} disabled={editado === null}>
              Gerar de novo
            </button>
          </div>
        </article>
      </div>
    </section>
  )
}
