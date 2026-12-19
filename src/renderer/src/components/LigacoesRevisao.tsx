import { useCallback, useState } from 'react'
import type { Card } from '../../../shared/api'
import { mensagemDeErro } from '../dados'
import { DialogoConfirmar } from './DialogoConfirmar'
import { Icon } from './Icon'

interface LigacoesRevisaoProps {
  card: Card
}

/**
 * Commit aprovado e checkpoint da última tarefa do card. O checkpoint
 * leva de volta ao início da tarefa (com confirmação e desfazer).
 */
export function LigacoesRevisao({ card }: LigacoesRevisaoProps): React.JSX.Element | null {
  const [confirmar, setConfirmar] = useState(false)
  const [ocupado, setOcupado] = useState(false)
  const [recado, setRecado] = useState<string | null>(null)
  const cancelar = useCallback(() => setConfirmar(false), [])

  if (!card.commitAprovado && card.checkpointId === null) return null

  const copiar = (): void => {
    if (!card.commitAprovado) return
    void navigator.clipboard.writeText(card.commitAprovado).then(() => setRecado('Hash copiado'))
  }

  const voltar = (): void => {
    if (card.checkpointId === null) return
    setOcupado(true)
    window.bigorna.checkpoints
      .voltar(card.checkpointId)
      .then((r) => setRecado(`Arquivos no início da tarefa. O estado de antes ficou no checkpoint #${r.seguranca.id}.`))
      .catch((e: unknown) => setRecado(mensagemDeErro(e)))
      .finally(() => {
        setOcupado(false)
        setConfirmar(false)
      })
  }

  return (
    <div className="painel-card-revisao">
      {card.commitAprovado && (
        <button type="button" className="chip chip-botao" onClick={copiar} title={`Commit aprovado na revisão: ${card.commitAprovado} (clique para copiar)`}>
          <Icon nome="check" tamanho={12} /> commit <code>{card.commitAprovado.slice(0, 7)}</code>
        </button>
      )}
      {card.checkpointId !== null && (
        <button
          type="button"
          className="chip chip-botao"
          onClick={() => setConfirmar(true)}
          title="Checkpoint do início da última tarefa da IA neste card: voltar a ele"
        >
          <Icon nome="marco" tamanho={12} /> checkpoint #{card.checkpointId}
        </button>
      )}
      {recado && (
        <span className="dica" role="status">
          {recado}
        </span>
      )}
      <DialogoConfirmar
        aberto={confirmar}
        titulo={`Voltar ao checkpoint #${card.checkpointId}?`}
        confirmar="Voltar os arquivos"
        perigo
        ocupado={ocupado}
        onConfirmar={voltar}
        onCancelar={cancelar}
      >
        <p>Os arquivos do projeto ficam como no início da última tarefa deste card.</p>
        <p>Antes, a Bigorna guarda o estado de agora num checkpoint novo, para você poder desfazer em Checkpoints, no Terminal.</p>
      </DialogoConfirmar>
    </div>
  )
}
