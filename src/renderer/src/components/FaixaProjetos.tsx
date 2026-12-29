import { useEffect, useRef } from 'react'
import type { EstadoIa } from '../../../shared/api'
import { ROTULO_IA } from '../dados'
import { Icon, type NomeIcone } from './Icon'

export interface ItemFaixa {
  /** Id do projeto, ou o que a tela usar para "sem projeto" e "todos". */
  id: string | null
  nome: string
  icone: NomeIcone
  dica: string
  /** Terminais abertos, cards... zero não aparece. */
  contador: number
  rotuloContador: string
  estado: EstadoIa | null
}

interface FaixaProjetosProps {
  itens: ItemFaixa[]
  atual: string | null
  /** A tela está à vista: só então Ctrl+Alt+←/→ trocam de projeto. */
  ativo: boolean
  onEscolher: (id: string | null) => void
  onAdicionar: () => void
}

/** Um projeto por aba, no Terminal e no Sprint. */
export function FaixaProjetos({ itens, atual, ativo, onEscolher, onAdicionar }: FaixaProjetosProps): React.JSX.Element {
  const ref = useRef({ itens, atual, onEscolher })
  ref.current = { itens, atual, onEscolher }
  useEffect(() => {
    if (!ativo) return
    const aoTeclar = (evento: KeyboardEvent): void => {
      if (!evento.ctrlKey || !evento.altKey || (evento.key !== 'ArrowLeft' && evento.key !== 'ArrowRight')) return
      const { itens: lista, atual: agora, onEscolher: escolher } = ref.current
      if (lista.length < 2) return
      evento.preventDefault()
      const posicao = Math.max(
        lista.findIndex((i) => i.id === agora),
        0
      )
      const passo = evento.key === 'ArrowLeft' ? -1 : 1
      escolher(lista[(posicao + passo + lista.length) % lista.length].id)
    }
    window.addEventListener('keydown', aoTeclar)
    return () => window.removeEventListener('keydown', aoTeclar)
  }, [ativo])

  return (
    <nav className="faixa-projetos" aria-label="Projetos">
      <ul role="tablist" aria-label="Projetos">
        {itens.map((item) => (
          <li key={item.id ?? 'sem-projeto'}>
            <button
              type="button"
              role="tab"
              aria-selected={item.id === atual}
              className="faixa-projeto"
              data-ativo={item.id === atual || undefined}
              onClick={() => onEscolher(item.id)}
              title={`${item.dica}\nCtrl+Alt+← e → trocam de projeto`}
            >
              <Icon nome={item.icone} tamanho={14} />
              <span className="faixa-projeto-nome">{item.nome}</span>
              {item.estado && <span className="brasa-ponto" data-estado={item.estado} aria-label={ROTULO_IA[item.estado]} />}
              {item.contador > 0 && (
                <span className="faixa-projeto-contador" aria-label={`${item.contador} ${item.rotuloContador}`}>
                  {item.contador}
                </span>
              )}
            </button>
          </li>
        ))}
      </ul>
      <button type="button" className="faixa-projeto-novo" onClick={onAdicionar} aria-label="Adicionar projeto" title="Adicionar uma pasta de projeto">
        <Icon nome="mais" tamanho={14} />
        <span>Projeto</span>
      </button>
    </nav>
  )
}
