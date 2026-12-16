import { useCallback, useMemo, useRef, useState } from 'react'
import { COLUNAS, type Card, type Coluna } from '../../../shared/api'
import { CartaoCard } from '../components/CartaoCard'
import { Faiscas } from '../components/Faiscas'
import { usePreferencias } from '../preferencias'
import { Icon } from '../components/Icon'
import { PainelCard } from '../components/PainelCard'
import { TopBar } from '../components/TopBar'
import { estadoDoCard, mensagemDeErro, useCards, useMetricas, useProjetos, useSessoesIa } from '../dados'
import { PainelMetricas } from '../components/PainelMetricas'
import { ResumoSprint } from '../components/ResumoSprint'

const TIPO_ARRASTE = 'application/x-bigorna-card'

interface SprintProps {
  /** Card aberto no painel lateral (a paleta e a Home também abrem cards). */
  selecionado: string | null
  onSelecionar: (id: string | null) => void
  onComecar: (cardId: string, perfilId: string | null) => void
}

interface Alvo {
  coluna: Coluna
  indice: number
}

interface Faisca {
  x: number
  y: number
  chave: number
}

/** Onde o card cai: antes do primeiro card cujo meio está abaixo do ponteiro. */
function indiceNaLista(lista: HTMLElement, y: number, arrastado: string | null): number {
  const cartoes = [...lista.querySelectorAll<HTMLElement>('[data-card]')].filter(
    (el) => el.dataset.card !== arrastado
  )
  const posicao = cartoes.findIndex((el) => {
    const caixa = el.getBoundingClientRect()
    return y < caixa.top + caixa.height / 2
  })
  return posicao === -1 ? cartoes.length : posicao
}

export function Sprint({ selecionado, onSelecionar, onComecar }: SprintProps): React.JSX.Element {
  const cards = useCards()
  const projetos = useProjetos()
  const sessoes = useSessoesIa()
  const preferencias = usePreferencias()
  const [arrastado, setArrastado] = useState<string | null>(null)
  const [alvo, setAlvo] = useState<Alvo | null>(null)
  const [criandoEm, setCriandoEm] = useState<Coluna | null>(null)
  const [faisca, setFaisca] = useState<Faisca | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const contadorFaisca = useRef(0)
  const { metricas, novoSprint } = useMetricas()
  // Quadro ou Métricas: lembra a última escolha entre visitas à tela.
  const [vista, setVista] = useState<'quadro' | 'metricas'>(() =>
    localStorage.getItem('bigorna.sprint.vista') === 'metricas' ? 'metricas' : 'quadro'
  )
  const trocarVista = (nova: 'quadro' | 'metricas'): void => {
    localStorage.setItem('bigorna.sprint.vista', nova)
    setVista(nova)
  }

  const porColuna = useMemo(() => {
    const mapa = new Map<Coluna, Card[]>(COLUNAS.map((c) => [c, []]))
    for (const card of cards ?? []) mapa.get(card.coluna)?.push(card)
    return mapa
  }, [cards])

  const projetoPorId = useMemo(() => new Map(projetos.map((p) => [p.id, p])), [projetos])

  const acenderFaisca = (x: number, y: number): void => {
    if (!preferencias.faiscas) return
    contadorFaisca.current += 1
    setFaisca({ x, y, chave: contadorFaisca.current })
  }
  const apagarFaisca = useCallback(() => setFaisca(null), [])

  const mover = async (card: Card, coluna: Coluna, indice: number, ponto?: { x: number; y: number }): Promise<void> => {
    try {
      await window.bigorna.kanban.mover(card.id, coluna, indice)
      if (coluna === 'Feito' && card.coluna !== 'Feito' && ponto) acenderFaisca(ponto.x, ponto.y)
    } catch (e) {
      setErro(mensagemDeErro(e))
    }
  }

  const aoSoltar = (coluna: Coluna, evento: React.DragEvent<HTMLElement>): void => {
    evento.preventDefault()
    const id = evento.dataTransfer.getData(TIPO_ARRASTE)
    const card = cards?.find((c) => c.id === id)
    const indice = alvo?.coluna === coluna ? alvo.indice : (porColuna.get(coluna)?.length ?? 0)
    setAlvo(null)
    setArrastado(null)
    if (card) void mover(card, coluna, indice, { x: evento.clientX, y: evento.clientY })
  }

  /** Teclado primeiro: Alt + setas movem o card sem precisar do mouse. */
  const aoTeclarCard = (card: Card, evento: React.KeyboardEvent<HTMLElement>): void => {
    if (evento.key === 'Enter' || evento.key === ' ') {
      evento.preventDefault()
      onSelecionar(card.id)
      return
    }
    if (!evento.altKey) return
    const lista = porColuna.get(card.coluna) ?? []
    const posicao = lista.findIndex((c) => c.id === card.id)
    const colunaAtual = COLUNAS.indexOf(card.coluna)
    const caixa = evento.currentTarget.getBoundingClientRect()
    const ponto = { x: caixa.left + 24, y: caixa.top + caixa.height / 2 }
    let destino: { coluna: Coluna; indice: number } | null = null
    if (evento.key === 'ArrowRight' && colunaAtual < COLUNAS.length - 1) {
      destino = { coluna: COLUNAS[colunaAtual + 1], indice: Number.MAX_SAFE_INTEGER }
    } else if (evento.key === 'ArrowLeft' && colunaAtual > 0) {
      destino = { coluna: COLUNAS[colunaAtual - 1], indice: Number.MAX_SAFE_INTEGER }
    } else if (evento.key === 'ArrowUp' && posicao > 0) {
      destino = { coluna: card.coluna, indice: posicao - 1 }
    } else if (evento.key === 'ArrowDown' && posicao < lista.length - 1) {
      destino = { coluna: card.coluna, indice: posicao + 1 }
    }
    if (!destino) return
    evento.preventDefault()
    const alvoFoco = card.id
    void mover(card, destino.coluna, destino.indice, ponto).then(() => {
      // O card remonta em outra coluna: devolve o foco para ele.
      requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-card="${alvoFoco}"]`)?.focus())
    })
  }

  const total = cards?.length ?? 0
  const forjados = porColuna.get('Feito')?.length ?? 0

  return (
    <section className="tela tela-larga">
      <TopBar
        titulo="Sprint"
        subtitulo={
          cards === null
            ? 'Carregando o quadro…'
            : `${total} ${total === 1 ? 'card' : 'cards'}, ${forjados} ${forjados === 1 ? 'forjado' : 'forjados'}. O Claude Code lê e move estes cards pelo MCP.`
        }
      >
        <div className="sprint-vistas" role="tablist" aria-label="Vista do sprint">
          <button type="button" role="tab" aria-selected={vista === 'quadro'} onClick={() => trocarVista('quadro')}>
            Quadro
          </button>
          <button type="button" role="tab" aria-selected={vista === 'metricas'} onClick={() => trocarVista('metricas')}>
            Métricas
          </button>
        </div>
      </TopBar>

      {erro && (
        <p className="aviso" role="alert">
          {erro}
          <button type="button" className="aviso-fechar" onClick={() => setErro(null)} aria-label="Fechar aviso">
            <Icon nome="fechar" tamanho={14} />
          </button>
        </p>
      )}

      {vista === 'metricas' ? (
        metricas ? (
          <PainelMetricas
            metricas={metricas}
            onNovoSprint={novoSprint}
            onVerCard={(id) => {
              trocarVista('quadro')
              onSelecionar(id)
            }}
          />
        ) : (
          <p className="painel-vazio">Calculando as métricas…</p>
        )
      ) : (
        <>
          {metricas && <ResumoSprint metricas={metricas} onAbrir={() => trocarVista('metricas')} />}
          <div className="kanban">
            {COLUNAS.map((coluna, indiceColuna) => {
              const lista = porColuna.get(coluna) ?? []
              const alvoAqui = alvo?.coluna === coluna ? alvo.indice : null
              const visiveis = lista.filter((c) => c.id !== arrastado)
              return (
                <div
                  key={coluna}
                  className={`coluna mv-rise mv-d${indiceColuna + 2}`}
                  data-coluna={coluna}
                  data-alvo={alvoAqui !== null || undefined}
                  onDragOver={(evento) => {
                    if (!evento.dataTransfer.types.includes(TIPO_ARRASTE)) return
                    evento.preventDefault()
                    evento.dataTransfer.dropEffect = 'move'
                    const listaEl = evento.currentTarget.querySelector<HTMLElement>('.coluna-lista')
                    const indice = listaEl ? indiceNaLista(listaEl, evento.clientY, arrastado) : lista.length
                    if (alvo?.coluna !== coluna || alvo.indice !== indice) setAlvo({ coluna, indice })
                  }}
                  onDragLeave={(evento) => {
                    if (!evento.currentTarget.contains(evento.relatedTarget as Node | null)) setAlvo(null)
                  }}
                  onDrop={(evento) => aoSoltar(coluna, evento)}
                >
                  <header className="coluna-cabecalho">
                    <span className="coluna-ponto" aria-hidden="true" />
                    <h2>{coluna === 'Feito' ? 'Feito' : coluna}</h2>
                    <span className="contador contador-coluna">{lista.length}</span>
                    <button
                      type="button"
                      className="icone-botao"
                      onClick={() => setCriandoEm(coluna)}
                      aria-label={`Novo card em ${coluna}`}
                      title="Novo card"
                    >
                      <Icon nome="mais" tamanho={16} />
                    </button>
                  </header>

                  <div className="coluna-lista">
                    {visiveis.map((card, i) => (
                      <div key={card.id} className="kcard-vaga">
                        {alvoAqui === i && <div className="kcard-marcador" />}
                        <CartaoCard
                          card={card}
                          projeto={card.projetoId ? projetoPorId.get(card.projetoId) : undefined}
                          estadoIa={estadoDoCard(sessoes, card.id)}
                          selecionado={selecionado === card.id}
                          arrastando={false}
                          onAbrir={() => onSelecionar(card.id)}
                          onArrastar={(evento) => {
                            evento.dataTransfer.setData(TIPO_ARRASTE, card.id)
                            evento.dataTransfer.effectAllowed = 'move'
                            // Esconde o original só depois que o navegador fotografou o arraste.
                            requestAnimationFrame(() => setArrastado(card.id))
                          }}
                          onSoltarArraste={() => {
                            setArrastado(null)
                            setAlvo(null)
                          }}
                          onTeclar={(evento) => aoTeclarCard(card, evento)}
                        />
                      </div>
                    ))}
                    {alvoAqui !== null && alvoAqui >= visiveis.length && <div className="kcard-marcador" />}

                    {criandoEm === coluna && (
                      <NovoCardRapido
                        coluna={coluna}
                        onFechar={() => setCriandoEm(null)}
                        onCriado={(id) => onSelecionar(id)}
                        onErro={setErro}
                      />
                    )}

                    {cards !== null && lista.length === 0 && criandoEm !== coluna && alvoAqui === null && (
                      <div className="coluna-vazia">{coluna === 'Feito' ? 'Nada forjado ainda' : 'Nenhum card aqui'}</div>
                    )}
                    {coluna === 'Feito' && <p className="coluna-dica">Só você forja um card. A IA entrega em Em revisão.</p>}
                  </div>
                </div>
              )
            })}
          </div>
        </>
      )}

      {faisca && <Faiscas key={faisca.chave} x={faisca.x} y={faisca.y} aoTerminar={apagarFaisca} />}

      <PainelCard
        id={selecionado}
        onFechar={() => onSelecionar(null)}
        onComecar={onComecar}
        onForjado={acenderFaisca}
      />
    </section>
  )
}

interface NovoCardRapidoProps {
  coluna: Coluna
  onFechar: () => void
  onCriado: (id: string) => void
  onErro: (mensagem: string) => void
}

/** Criar card sem modal: escreve o título, Enter cria, Esc desiste. */
function NovoCardRapido({ coluna, onFechar, onCriado, onErro }: NovoCardRapidoProps): React.JSX.Element {
  const [titulo, setTitulo] = useState('')
  const [salvando, setSalvando] = useState(false)

  const criar = async (): Promise<void> => {
    if (!titulo.trim() || salvando) return
    setSalvando(true)
    try {
      const card = await window.bigorna.kanban.criar({ titulo, coluna })
      onFechar()
      onCriado(card.id)
    } catch (e) {
      onErro(mensagemDeErro(e))
      setSalvando(false)
    }
  }

  return (
    <form
      className="kcard kcard-novo"
      onSubmit={(evento) => {
        evento.preventDefault()
        void criar()
      }}
    >
      <textarea
        autoFocus
        rows={2}
        value={titulo}
        maxLength={200}
        placeholder="O que precisa ser feito?"
        aria-label="Título do novo card"
        onChange={(evento) => setTitulo(evento.target.value)}
        onKeyDown={(evento) => {
          if (evento.key === 'Enter' && !evento.shiftKey) {
            evento.preventDefault()
            void criar()
          }
          if (evento.key === 'Escape') onFechar()
        }}
        onBlur={() => {
          if (!titulo.trim()) onFechar()
        }}
      />
      <div className="kcard-novo-acoes">
        <span className="dica">Enter cria · Esc cancela</span>
        <button type="submit" className="botao botao-brasa" disabled={!titulo.trim() || salvando}>
          Criar
        </button>
      </div>
    </form>
  )
}
