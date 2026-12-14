import { useEffect, useMemo, useRef, useState } from 'react'
import { mensagemDeErro, useCards } from '../dados'
import { Icon, type NomeIcone } from './Icon'
import type { Tela } from './Sidebar'

interface PaletaProps {
  onFechar: () => void
  onNavegar: (tela: Tela) => void
  onVerCard: (cardId: string) => void
  onComecar: (cardId: string) => void
  onNovoTerminal: () => void
  focoAtivo: boolean
  onAlternarFoco: () => void
}

interface Acao {
  id: string
  rotulo: string
  detalhe?: string
  icone: NomeIcone
  executar: () => void | Promise<void>
}

/** Tira acentos e caixa: "configuracoes" acha "Configurações". */
function normalizar(texto: string): string {
  return texto.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()
}

/** Paleta de comandos (Ctrl+K): tudo do app a um teclado de distância. */
export function Paleta({ onFechar, onNavegar, onVerCard, onComecar, onNovoTerminal, focoAtivo, onAlternarFoco }: PaletaProps): React.JSX.Element {
  const cards = useCards()
  const [busca, setBusca] = useState('')
  const [indice, setIndice] = useState(0)
  const [erro, setErro] = useState<string | null>(null)
  const listaRef = useRef<HTMLUListElement>(null)

  const acoes = useMemo((): Acao[] => {
    const fixas: Acao[] = [
      { id: 'ir-home', rotulo: 'Ir para Home', detalhe: 'Ctrl+1', icone: 'home', executar: () => onNavegar('home') },
      { id: 'ir-sprint', rotulo: 'Ir para Sprint', detalhe: 'Ctrl+2', icone: 'sprint', executar: () => onNavegar('sprint') },
      { id: 'ir-terminal', rotulo: 'Ir para Terminal', detalhe: 'Ctrl+3', icone: 'terminal', executar: () => onNavegar('workspace') },
      { id: 'ir-contexto', rotulo: 'Ir para Contexto da IA', detalhe: 'Ctrl+4', icone: 'contexto', executar: () => onNavegar('contexto') },
      { id: 'ir-evolucao', rotulo: 'Ir para Evolução', detalhe: 'Ctrl+5', icone: 'evolucao', executar: () => onNavegar('evolucao') },
      { id: 'ir-config', rotulo: 'Ir para Configurações', detalhe: 'Ctrl+6', icone: 'config', executar: () => onNavegar('config') },
      { id: 'novo-terminal', rotulo: 'Novo terminal', icone: 'terminal', executar: onNovoTerminal },
      {
        id: 'modo-foco',
        rotulo: focoAtivo ? 'Sair do modo foco' : 'Entrar no modo foco (25 + 5 min)',
        detalhe: 'Ctrl+Shift+F',
        icone: 'play',
        executar: onAlternarFoco
      },
      {
        id: 'novo-projeto',
        rotulo: 'Adicionar pasta de projeto',
        icone: 'pasta',
        executar: async () => {
          await window.bigorna.projetos.adicionar()
        }
      }
    ]
    const doCard: Acao[] = (cards ?? []).flatMap((card) => [
      {
        id: `ver-${card.id}`,
        rotulo: `${card.id} · ${card.titulo}`,
        detalhe: card.coluna,
        icone: 'sprint' as const,
        executar: () => onVerCard(card.id)
      },
      {
        id: `comecar-${card.id}`,
        rotulo: `Começar no terminal: ${card.titulo}`,
        detalhe: card.id,
        icone: 'play' as const,
        executar: () => onComecar(card.id)
      }
    ])
    const titulo = busca.trim()
    const criar: Acao[] = titulo
      ? [
          {
            id: 'criar-card',
            rotulo: `Criar card: ${titulo}`,
            detalhe: 'A fazer',
            icone: 'mais',
            executar: async () => {
              const card = await window.bigorna.kanban.criar({ titulo })
              onVerCard(card.id)
            }
          }
        ]
      : []
    const termo = normalizar(titulo)
    const filtradas = [...fixas, ...doCard].filter((a) =>
      termo ? normalizar(`${a.rotulo} ${a.detalhe ?? ''}`).includes(termo) : !a.id.startsWith('comecar-')
    )
    return [...filtradas.slice(0, 40), ...criar]
  }, [cards, busca, onNavegar, onNovoTerminal, onVerCard, onComecar, focoAtivo, onAlternarFoco])

  useEffect(() => setIndice(0), [busca])

  useEffect(() => {
    listaRef.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' })
  }, [indice])

  const executar = (acao: Acao | undefined): void => {
    if (!acao) return
    Promise.resolve(acao.executar())
      .then(onFechar)
      .catch((e: unknown) => setErro(mensagemDeErro(e)))
  }

  return (
    <div className="paleta-fundo" onMouseDown={(e) => e.target === e.currentTarget && onFechar()}>
      <div className="paleta-caixa" role="dialog" aria-modal="true" aria-label="Paleta de comandos">
        <div className="paleta-busca">
          <Icon nome="busca" tamanho={16} />
          <input
            autoFocus
            value={busca}
            placeholder="Buscar card, tela ou ação. Escreva um título para criar um card."
            aria-label="Buscar comando"
            aria-controls="paleta-lista"
            aria-activedescendant={acoes[indice] ? `paleta-${acoes[indice].id}` : undefined}
            onChange={(e) => setBusca(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') {
                e.preventDefault()
                setIndice((i) => Math.min(i + 1, acoes.length - 1))
              } else if (e.key === 'ArrowUp') {
                e.preventDefault()
                setIndice((i) => Math.max(i - 1, 0))
              } else if (e.key === 'Enter') {
                e.preventDefault()
                executar(acoes[indice])
              } else if (e.key === 'Escape') {
                e.preventDefault()
                onFechar()
              }
            }}
          />
          <kbd>Esc</kbd>
        </div>
        {erro && (
          <p className="aviso" role="alert">
            {erro}
          </p>
        )}
        <ul className="paleta-lista" id="paleta-lista" role="listbox" ref={listaRef}>
          {acoes.map((acao, i) => (
            <li
              key={acao.id}
              id={`paleta-${acao.id}`}
              role="option"
              aria-selected={i === indice}
              onMouseMove={() => setIndice(i)}
              onClick={() => executar(acao)}
            >
              <Icon nome={acao.icone} tamanho={16} />
              <span className="paleta-rotulo">{acao.rotulo}</span>
              {acao.detalhe && <span className="paleta-detalhe">{acao.detalhe}</span>}
            </li>
          ))}
          {acoes.length === 0 && <li className="paleta-nada">Nada encontrado</li>}
        </ul>
      </div>
    </div>
  )
}
