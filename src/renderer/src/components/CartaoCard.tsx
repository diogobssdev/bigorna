import type { Card, EstadoIa, Projeto } from '../../../shared/api'
import { ROTULO_IA } from '../dados'
import { Icon } from './Icon'

interface CartaoCardProps {
  card: Card
  projeto?: Projeto
  estadoIa: EstadoIa | null
  selecionado: boolean
  arrastando: boolean
  onAbrir: () => void
  onArrastar: (evento: React.DragEvent<HTMLElement>) => void
  onSoltarArraste: () => void
  onTeclar: (evento: React.KeyboardEvent<HTMLElement>) => void
}

/** Face do card no Kanban: o essencial, sem poluir a coluna. */
export function CartaoCard({
  card,
  projeto,
  estadoIa,
  selecionado,
  arrastando,
  onAbrir,
  onArrastar,
  onSoltarArraste,
  onTeclar
}: CartaoCardProps): React.JSX.Element {
  return (
    <article
      className="kcard"
      data-card={card.id}
      data-selecionado={selecionado || undefined}
      data-arrastando={arrastando || undefined}
      data-feito={card.coluna === 'Feito' || undefined}
      data-ia={estadoIa ?? undefined}
      draggable
      tabIndex={0}
      role="button"
      aria-label={`${card.id}: ${card.titulo}, em ${card.coluna}. Alt + setas movem entre colunas.`}
      onClick={onAbrir}
      onKeyDown={onTeclar}
      onDragStart={onArrastar}
      onDragEnd={onSoltarArraste}
    >
      {estadoIa === 'trabalhando' && <span className="mv-brilha-borda" aria-hidden="true" />}
      <header className="kcard-topo">
        <span className="kcard-id">{card.id}</span>
        <span className="kcard-tamanho" title="Tamanho">
          {card.tamanho}
        </span>
      </header>
      <h3 className="kcard-titulo">{card.titulo}</h3>
      {(card.stack.length > 0 || projeto || estadoIa || card.coluna === 'Feito') && (
        <footer className="kcard-rodape">
          {projeto && <span className="kcard-projeto">{projeto.nome}</span>}
          {card.stack.slice(0, 3).map((item) => (
            <span key={item} className="chip">
              {item}
            </span>
          ))}
          {card.stack.length > 3 && <span className="chip">+{card.stack.length - 3}</span>}
          {estadoIa ? (
            <span className="kcard-ia" data-estado={estadoIa} title={ROTULO_IA[estadoIa]}>
              <span className="brasa-ponto" data-estado={estadoIa === 'terminou' ? 'apagada' : estadoIa} />
              {estadoIa === 'trabalhando' ? 'IA trabalhando' : ROTULO_IA[estadoIa]}
            </span>
          ) : (
            card.coluna === 'Feito' && (
              <span className="kcard-ia" data-estado="forjado">
                <Icon nome="check" tamanho={12} />
                Forjado
              </span>
            )
          )}
        </footer>
      )}
    </article>
  )
}
