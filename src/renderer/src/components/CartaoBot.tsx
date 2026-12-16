import type { Automacao, EstadoDisparo } from '../../../shared/api'
import { fraseDoBot, proximaVez, rotuloDaVez } from '../automacoes'
import { quando } from '../dados'
import { Icon } from './Icon'

const ESTADO: Record<EstadoDisparo, string> = {
  pendente: 'esperando você',
  executado: 'rodou',
  recusado: 'você recusou',
  limite: 'parou no limite do dia',
  erro: 'deu erro'
}

interface CartaoBotProps {
  bot: Automacao
  nomeProjeto: (id: string | null) => string
  onLigar: (ligada: boolean) => void
  onEditar: () => void
  onRemover: () => void
}

/** Um bot: quem é, o que faz numa frase, se está ligado e como foi a última vez. */
export function CartaoBot({ bot, nomeProjeto, onLigar, onEditar, onRemover }: CartaoBotProps): React.JSX.Element {
  const frase = fraseDoBot(bot, nomeProjeto)
  const proxima =
    bot.ligada && bot.gatilho === 'horario' && bot.hora
      ? rotuloDaVez(proximaVez(bot.hora, bot.diasUteis, bot.ultimo !== null && new Date(bot.ultimo.criadoEm).toDateString() === new Date().toDateString()))
      : null

  return (
    <li className="bot" data-desligado={!bot.ligada || undefined}>
      <div className="bot-topo">
        <span className="bot-icone" aria-hidden="true">
          <Icon nome={bot.icone} tamanho={20} />
        </span>
        <div className="bot-nome">
          <strong>{bot.nome}</strong>
          <span>{bot.ligada ? 'Ligado' : 'Desligado'}</span>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={bot.ligada}
          aria-label={`${bot.ligada ? 'Desligar' : 'Ligar'} ${bot.nome}`}
          className="interruptor"
          onClick={() => onLigar(!bot.ligada)}
        >
          <span />
        </button>
      </div>

      <p className="bot-frase">
        <span>{frase.quando},</span> {frase.entao}.
      </p>
      {bot.acao === 'comando' && <code className="bot-comando">{bot.alvo}</code>}

      <div className="bot-chips">
        <span className="chip" data-atencao={(!bot.confirmar && bot.acao !== 'tarefas') || undefined}>
          {bot.confirmar ? 'pede seu sim' : 'roda sozinho'}
        </span>
        <span className="chip numero">
          {bot.hoje}/{bot.limiteDia} hoje
        </span>
        {proxima && <span className="chip">próxima: {proxima}</span>}
      </div>

      <footer className="bot-rodape">
        <span className="bot-ultima" data-estado={bot.ultimo?.estado}>
          <Icon nome="historico" tamanho={14} />
          {bot.ultimo ? (
            <span title={bot.ultimo.detalhe || undefined}>
              {quando(bot.ultimo.criadoEm)} · {ESTADO[bot.ultimo.estado]}
            </span>
          ) : (
            <span>Ainda não rodou</span>
          )}
        </span>
        <span className="bot-acoes">
          <button type="button" className="botao botao-fantasma" onClick={onEditar}>
            Ajustar
          </button>
          <button type="button" className="icone-botao" onClick={onRemover} aria-label={`Remover o bot ${bot.nome}`} title="Remover (o registro dos disparos vai junto)">
            <Icon nome="lixeira" tamanho={14} />
          </button>
        </span>
      </footer>
    </li>
  )
}
