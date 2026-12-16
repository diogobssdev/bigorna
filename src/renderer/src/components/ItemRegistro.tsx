import type { EventoComCard } from '../../../shared/api'
import { GRUPO_DO_TIPO, ICONE_DO_TIPO, ROTULO_TIPO, horaDe } from '../seguranca'
import { Icon } from './Icon'

interface ItemRegistroProps {
  evento: EventoComCard
  /** Motivo do alerta, quando o evento pede um olhar. */
  risco: string | null
  visto: boolean
  onVerCard: (cardId: string) => void
  onMarcarVisto: (id: number) => void
}

/** Uma linha da linha do tempo: ícone do tipo, quem fez, o quê e em qual card. */
export function ItemRegistro({ evento, risco, visto, onVerCard, onMarcarVisto }: ItemRegistroProps): React.JSX.Element {
  const codigo = evento.tipo === 'comando' || evento.tipo === 'arquivo'
  return (
    <li className="lt-item" data-grupo={GRUPO_DO_TIPO[evento.tipo]} data-risco={(risco && !visto) || undefined}>
      <span className="lt-icone" aria-hidden="true">
        <Icon nome={risco ? 'alerta' : ICONE_DO_TIPO[evento.tipo]} tamanho={14} />
      </span>
      <div className="lt-corpo">
        <div className="lt-linha">
          <span className="lt-autor" data-autor={evento.autor}>
            {evento.autor === 'ia' ? 'IA' : 'Bigorna'}
          </span>
          <span className="lt-tipo">{ROTULO_TIPO[evento.tipo]}</span>
          {evento.perfil && <span className="chip">{evento.perfil}</span>}
          <time dateTime={evento.criadoEm} title={new Date(evento.criadoEm).toLocaleString('pt-BR')}>
            {horaDe(evento.criadoEm)}
          </time>
        </div>
        {codigo ? <code className="lt-codigo-texto">{evento.texto}</code> : <p className="lt-texto">{evento.texto}</p>}
        {risco && (
          <div className="lt-alerta">
            <span>{risco}</span>
            {!visto && (
              <button type="button" className="botao botao-fantasma" onClick={() => onMarcarVisto(evento.id)}>
                <Icon nome="check" tamanho={12} /> Visto
              </button>
            )}
          </div>
        )}
      </div>
      <button type="button" className="kcard-id lt-card" onClick={() => onVerCard(evento.cardId)} title={evento.tituloCard}>
        {evento.cardId}
      </button>
    </li>
  )
}
