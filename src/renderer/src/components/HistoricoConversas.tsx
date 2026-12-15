import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import type { ConversaAntiga } from '../../../shared/api'
import { mensagemDeErro, quando, useHistorico } from '../dados'
import { Icon } from './Icon'
import { Ilustracao } from './Ilustracao'

interface HistoricoConversasProps {
  aberto: boolean
  onFechar: () => void
  onRetomar: (conversa: ConversaAntiga) => void
}

/** Última pasta do caminho: o caminho inteiro fica no title. */
function nomeDaPasta(caminho: string): string {
  return caminho.split(/[\\/]/).filter(Boolean).at(-1) ?? caminho
}

function custo(valor: number | null): string | null {
  return valor === null ? null : `US$ ${valor.toFixed(2).replace('.', ',')}`
}

/**
 * Conversas antigas do Claude Code abertas pela Bigorna. Retomar abre uma aba
 * na mesma pasta e com o mesmo perfil e roda `claude --resume`: a conversa
 * volta com todo o contexto que o Claude Code guardou.
 */
export function HistoricoConversas({ aberto, onFechar, onRetomar }: HistoricoConversasProps): React.JSX.Element {
  const conversas = useHistorico()
  const [filtro, setFiltro] = useState('')
  const [erro, setErro] = useState<string | null>(null)
  const painelRef = useRef<HTMLElement>(null)
  const buscaRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!aberto) return
    buscaRef.current?.focus({ preventScroll: true })
    const aoTeclar = (evento: KeyboardEvent): void => {
      if (evento.key === 'Escape' && !evento.defaultPrevented) onFechar()
    }
    window.addEventListener('keydown', aoTeclar)
    return () => window.removeEventListener('keydown', aoTeclar)
  }, [aberto, onFechar])

  const visiveis = useMemo(() => {
    const termo = filtro.trim().toLowerCase()
    if (!conversas || !termo) return conversas ?? []
    return conversas.filter((c) => [c.titulo, c.cardId ?? '', c.pasta, c.perfil].some((t) => t.toLowerCase().includes(termo)))
  }, [conversas, filtro])

  const esquecer = (id: string): void => {
    setErro(null)
    window.bigorna.historico.esquecer(id).catch((e: unknown) => setErro(mensagemDeErro(e)))
  }

  // Portal: a animação de entrada da tela usa transform, que prenderia o position: fixed.
  return createPortal(
    <aside
      ref={painelRef}
      className="painel-card painel-historico"
      data-aberto={aberto || undefined}
      data-sobrepoe={aberto || undefined}
      aria-hidden={!aberto}
      aria-label="Conversas antigas"
      inert={!aberto}
    >
      <div className="painel-card-conteudo">
        <header className="painel-card-topo">
          <Icon nome="historico" tamanho={16} />
          <h2 className="historico-titulo">Conversas antigas</h2>
          <button type="button" className="icone-botao" onClick={onFechar} aria-label="Fechar" title="Fechar (Esc)">
            <Icon nome="fechar" tamanho={16} />
          </button>
        </header>
        <p className="historico-dica">
          Retomar abre uma aba na mesma pasta e perfil e volta à conversa com o contexto que o Claude Code guardou.
        </p>

        <input
          ref={buscaRef}
          className="campo-texto historico-busca"
          type="search"
          value={filtro}
          onChange={(e) => setFiltro(e.target.value)}
          placeholder="Filtrar por pedido, card ou pasta"
          aria-label="Filtrar conversas"
        />
        {erro && (
          <p className="historico-erro" role="alert">
            {erro}
          </p>
        )}

        {conversas && conversas.length === 0 && (
          <div className="historico-vazio">
            <Ilustracao nome="forja" tamanho="pequena" />
            <p>Nenhuma conversa ainda. As sessões do Claude Code abertas pela Bigorna aparecem aqui depois do primeiro pedido.</p>
          </div>
        )}
        {conversas && conversas.length > 0 && visiveis.length === 0 && <p className="historico-dica">Nada com esse filtro.</p>}

        <ul className="historico-lista">
          {visiveis.map((c) => (
            <li key={c.id} className="historico-item">
              <p className="historico-pedido" title={c.titulo}>
                {c.titulo || 'Sem pedido registrado'}
              </p>
              <p className="historico-meta">
                {c.cardId && <span className="kcard-id">{c.cardId}</span>}
                <span title={c.pasta}>
                  <Icon nome="pasta" tamanho={12} /> {nomeDaPasta(c.pasta)}
                </span>
                <span>{c.perfil}</span>
                <time dateTime={c.atualizadaEm} title={new Date(c.atualizadaEm).toLocaleString('pt-BR')}>
                  {quando(c.atualizadaEm)}
                </time>
                {custo(c.custoUsd) && <span className="numero">{custo(c.custoUsd)}</span>}
              </p>
              <div className="historico-acoes">
                {c.aberta ? (
                  <span className="chip">aberta agora</span>
                ) : (
                  <button type="button" className="botao botao-brasa" onClick={() => onRetomar(c)}>
                    <Icon nome="play" tamanho={12} /> Retomar
                  </button>
                )}
                <button
                  type="button"
                  className="icone-botao icone-botao-mini"
                  onClick={() => esquecer(c.id)}
                  aria-label="Tirar do histórico"
                  title="Tirar do histórico (a conversa continua no Claude Code)"
                >
                  <Icon nome="lixeira" tamanho={12} />
                </button>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </aside>,
    document.body
  )
}
