import { useCallback, useState } from 'react'
import { contarEvals } from '../../../shared/evals'
import { useEvals } from '../dados'
import { entreDias, porCento } from '../evals'
import { BarrasEvals } from './BarrasEvals'
import { Icon } from './Icon'
import { PainelEvals } from './PainelEvals'

/** Resumo dos evals na Segurança: a nota da semana e a porta para o painel. */
export function CartaoEvals(): React.JSX.Element | null {
  const dados = useEvals()
  const [aberto, setAberto] = useState(false)
  const fechar = useCallback(() => setAberto(false), [])
  if (!dados) return null

  const { evals, licoes, config } = dados
  const semana = contarEvals(entreDias(evals, 0, 7))
  const ativas = licoes.filter((l) => l.estado === 'ativa').length
  const avaliando = evals.some((e) => e.estado === 'avaliando')

  return (
    <>
      <button type="button" className="painel evals-cartao" onClick={() => setAberto(true)} aria-haspopup="dialog">
        <span className="evals-cartao-nota" data-vazio={semana.taxa === null || undefined}>
          {semana.taxa === null ? '–' : porCento(semana.taxa)}
        </span>
        <span className="evals-cartao-texto">
          <strong>Evals da IA</strong>
          <span>
            {!config.ligado
              ? 'Desligados. Abra para ligar.'
              : evals.length === 0
                ? 'Um juiz separado confere cada resposta do Claude Code. A primeira nota sai quando ele terminar uma tarefa.'
                : `${semana.aprovados} de ${semana.aprovados + semana.reprovados} respostas aprovadas em 7 dias · ${semana.criticas} com falha crítica · ${ativas} ${ativas === 1 ? 'lição ativa' : 'lições ativas'}`}
            {avaliando && ' · avaliando agora'}
          </span>
        </span>
        {evals.length > 0 && <BarrasEvals evals={evals} dias={14} />}
        <span className="evals-cartao-abrir">
          Abrir painel <Icon nome="seta" tamanho={14} />
        </span>
      </button>
      {aberto && <PainelEvals evals={evals} licoes={licoes} config={config} onFechar={fechar} />}
    </>
  )
}
