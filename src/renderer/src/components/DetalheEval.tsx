import { useEffect, useState } from 'react'
import { CRITERIOS, type EvalDetalhe, type EvalResumo, type Licao, type ParecerHumano } from '../../../shared/evals'
import { mensagemDeErro } from '../dados'
import { ESTADOS, VEREDITOS, dolares } from '../evals'
import { Icon } from './Icon'

interface DetalheEvalProps {
  resumo: EvalResumo
  licao: Licao | null
}

/** Uma resposta avaliada: nota por critério com a prova, o parecer da pessoa, a lição e o trace. */
export function DetalheEval({ resumo, licao }: DetalheEvalProps): React.JSX.Element {
  const [detalhe, setDetalhe] = useState<EvalDetalhe | null>(null)
  const [erro, setErro] = useState<string | null>(null)

  // O resumo muda de identidade a cada releitura: a lição e o parecer chegam depois da nota.
  useEffect(() => {
    let vivo = true
    window.bigorna.evals
      .ler(resumo.id)
      .then((lido) => vivo && setDetalhe(lido))
      .catch((e: unknown) => vivo && setErro(mensagemDeErro(e)))
    return () => {
      vivo = false
    }
  }, [resumo])

  const tentar = (trabalho: Promise<unknown>): void => {
    setErro(null)
    trabalho.catch((e: unknown) => setErro(mensagemDeErro(e)))
  }
  const opinar = (parecer: ParecerHumano): void =>
    tentar(window.bigorna.evals.revisar(resumo.id, resumo.humano === parecer ? null : parecer))

  const estado = ESTADOS[resumo.estado]
  return (
    <>
      <header className="evals-detalhe-topo">
        <span className="evals-estado" data-estado={resumo.estado}>
          <Icon nome={estado.icone} tamanho={14} /> {estado.rotulo}
          {resumo.falhaCritica && ' com falha crítica'}
        </span>
        <button
          type="button"
          className="botao"
          disabled={resumo.estado === 'avaliando'}
          onClick={() => tentar(window.bigorna.evals.reavaliar(resumo.id))}
        >
          <Icon nome="recarregar" tamanho={14} /> Avaliar de novo
        </button>
      </header>
      {resumo.resumo && <p className="evals-resumo">{resumo.resumo}</p>}
      {(erro ?? detalhe?.erro) && (
        <p className="historico-erro" role="alert">
          {erro ?? detalhe?.erro}
        </p>
      )}

      {resumo.criterios.length > 0 && (
        <ul className="evals-criterios">
          {resumo.criterios.map((n) => {
            const criterio = CRITERIOS.find((c) => c.id === n.id)
            return (
              <li key={n.id} data-veredito={n.veredito}>
                <span className="evals-veredito">{VEREDITOS[n.veredito]}</span>
                <div>
                  <strong>
                    {criterio?.nome ?? n.id}
                    {criterio?.critico && <span className="chip">crítico</span>}
                  </strong>
                  <p>{n.motivo}</p>
                  {n.veredito === 'falhou' && n.citacao && <blockquote>{n.citacao}</blockquote>}
                </div>
              </li>
            )
          })}
        </ul>
      )}

      {resumo.estado !== 'avaliando' && (
        <div className="evals-parecer">
          <span>Seu parecer</span>
          <div className="segmentado" role="group" aria-label="Seu parecer sobre a resposta">
            <button type="button" aria-pressed={resumo.humano === 'aprovado'} onClick={() => opinar('aprovado')}>
              Aprovo
            </button>
            <button type="button" aria-pressed={resumo.humano === 'reprovado'} onClick={() => opinar('reprovado')}>
              Reprovo
            </button>
          </div>
          <span className="dica">Mede o juiz; não muda a nota.</span>
        </div>
      )}

      {detalhe?.licaoNota && (
        <section className="evals-licao">
          <h3>Lição</h3>
          <p>{detalhe.licaoNota}</p>
          {licao && <blockquote>{licao.texto}</blockquote>}
          {licao?.estado === 'ativa' && (
            <button type="button" className="botao" onClick={() => tentar(window.bigorna.evals.removerLicao(licao.id))}>
              Tirar do CLAUDE.md
            </button>
          )}
        </section>
      )}

      {detalhe && (
        <>
          <details className="evals-trecho" open>
            <summary>Pedido</summary>
            <pre>{detalhe.turno.pedido}</pre>
          </details>
          <details className="evals-trecho">
            <summary>Resposta</summary>
            <pre>{detalhe.turno.resposta}</pre>
          </details>
          <details className="evals-trecho">
            <summary>
              Passos ({detalhe.turno.passos.length}
              {detalhe.turno.cortado === 'passos' && ', alguns cortados por tamanho'})
            </summary>
            <ol className="evals-passos">
              {detalhe.turno.passos.map((p, i) => (
                <li key={i} data-falhou={p.falhou || undefined}>
                  <strong>
                    {p.ferramenta}
                    {p.agente && ` · ${p.agente}`}
                    {p.falhou && ' · falhou'}
                  </strong>
                  <pre>{p.entrada}</pre>
                  {p.saida && <pre>{p.saida}</pre>}
                </li>
              ))}
            </ol>
          </details>
          <p className="dica">
            {[
              detalhe.versoes.modelo && `respondeu ${detalhe.versoes.modelo}`,
              detalhe.versoes.juiz && `juiz ${detalhe.versoes.juiz}`,
              detalhe.versoes.rubrica && `rubrica ${detalhe.versoes.rubrica}`,
              detalhe.versoes.regras && `CLAUDE.md ${detalhe.versoes.regras}`,
              detalhe.duracaoMs > 0 && `${(detalhe.duracaoMs / 1000).toFixed(1).replace('.', ',')} s`,
              detalhe.custoUsd > 0 && dolares(detalhe.custoUsd)
            ]
              .filter(Boolean)
              .join(' · ')}
          </p>
        </>
      )}
    </>
  )
}
