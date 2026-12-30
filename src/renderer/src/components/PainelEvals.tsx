import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  CRITERIOS,
  LIMITES_EVALS,
  concordancia,
  contarEvals,
  porCriterio,
  type ConfigEvals,
  type EstadoEval,
  type EvalResumo,
  type Licao
} from '../../../shared/evals'
import { mensagemDeErro, quando } from '../dados'
import { ESTADOS, dolares, entreDias, porCento } from '../evals'
import { BarrasEvals } from './BarrasEvals'
import { DetalheEval } from './DetalheEval'
import { Icon } from './Icon'

type Aba = 'casos' | 'criterios' | 'licoes' | 'ajustes'
const ABAS: { id: Aba; rotulo: string }[] = [
  { id: 'casos', rotulo: 'Respostas' },
  { id: 'criterios', rotulo: 'Critérios' },
  { id: 'licoes', rotulo: 'Lições' },
  { id: 'ajustes', rotulo: 'Ajustes' }
]

interface PainelEvalsProps {
  evals: EvalResumo[]
  licoes: Licao[]
  config: ConfigEvals
  onFechar: () => void
}

/** Os evals por dentro: cada resposta com nota, prova e trace; os critérios; e o que a IA aprendeu. */
export function PainelEvals({ evals, licoes, config, onFechar }: PainelEvalsProps): React.JSX.Element {
  const [aba, setAba] = useState<Aba>('casos')
  const [projeto, setProjeto] = useState('todos')
  const [estado, setEstado] = useState<EstadoEval | 'todos'>('todos')
  const [escolhido, setEscolhido] = useState<number | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const fecharRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    const antes = document.activeElement
    fecharRef.current?.focus()
    const aoTeclar = (evento: KeyboardEvent): void => {
      if (evento.key === 'Escape' && !evento.defaultPrevented) onFechar()
    }
    window.addEventListener('keydown', aoTeclar)
    return () => {
      window.removeEventListener('keydown', aoTeclar)
      if (antes instanceof HTMLElement) antes.focus()
    }
  }, [onFechar])

  const projetos = useMemo(() => {
    const nomes = new Map<string, string>()
    for (const e of evals) if (e.projetoId && e.projeto) nomes.set(e.projetoId, e.projeto)
    for (const l of licoes) nomes.set(l.projetoId, l.projeto)
    return [...nomes].sort((a, b) => a[1].localeCompare(b[1]))
  }, [evals, licoes])

  const doProjeto = evals.filter((e) => projeto === 'todos' || (e.projetoId ?? 'sem') === projeto)
  const lista = doProjeto.filter((e) => estado === 'todos' || e.estado === estado)
  const atual = lista.find((e) => e.id === escolhido) ?? lista[0] ?? null
  const semana = contarEvals(entreDias(doProjeto, 0, 7))
  const passada = contarEvals(entreDias(doProjeto, 7, 14))
  const variacao = semana.taxa !== null && passada.taxa !== null ? Math.round((semana.taxa - passada.taxa) * 100) : null
  const pessoa = concordancia(doProjeto)
  const doProjetoLicoes = licoes.filter((l) => projeto === 'todos' || l.projetoId === projeto)

  const tentar = (trabalho: Promise<unknown>): void => {
    setErro(null)
    trabalho.catch((e: unknown) => setErro(mensagemDeErro(e)))
  }

  return createPortal(
    <div className="dialogo-fundo" data-sobrepoe onMouseDown={(e) => e.target === e.currentTarget && onFechar()}>
      <div className="evals" role="dialog" aria-modal="true" aria-labelledby="evals-titulo">
        <header className="evals-topo">
          <h2 id="evals-titulo">Evals da IA</h2>
          <div className="segmentado" role="group" aria-label="Parte do painel">
            {ABAS.map((a) => (
              <button key={a.id} type="button" aria-pressed={aba === a.id} onClick={() => setAba(a.id)}>
                {a.rotulo}
              </button>
            ))}
          </div>
          <select value={projeto} onChange={(e) => setProjeto(e.target.value)} aria-label="Projeto">
            <option value="todos">Todos os projetos</option>
            {projetos.map(([id, nome]) => (
              <option key={id} value={id}>
                {nome}
              </option>
            ))}
            <option value="sem">Sem projeto</option>
          </select>
          <button ref={fecharRef} type="button" className="icone-botao" onClick={onFechar} aria-label="Fechar" title="Fechar (Esc)">
            <Icon nome="fechar" tamanho={16} />
          </button>
        </header>

        <dl className="evals-numeros">
          <div>
            <dt>Aprovação em 7 dias</dt>
            <dd>
              {porCento(semana.taxa)}
              {variacao !== null && (
                <span data-tom={variacao < 0 ? 'pior' : variacao > 0 ? 'melhor' : undefined}>
                  {variacao > 0 ? '+' : ''}
                  {variacao} pontos na semana
                </span>
              )}
            </dd>
          </div>
          <div>
            <dt>Falhas críticas</dt>
            <dd>
              {semana.criticas}
              <span>de {semana.avaliados} avaliadas</span>
            </dd>
          </div>
          <div>
            <dt>Você e o juiz</dt>
            <dd>
              {pessoa.total ? `${pessoa.iguais} de ${pessoa.total}` : '–'}
              <span>{pessoa.total ? 'notas iguais' : 'dê o seu parecer nas respostas'}</span>
            </dd>
          </div>
          <div>
            <dt>Custo do juiz</dt>
            <dd>
              {dolares(semana.custoUsd)}
              <span>estimado, em 7 dias</span>
            </dd>
          </div>
          <div className="evals-numeros-barras">
            <dt>Últimos 14 dias</dt>
            <dd>
              <BarrasEvals evals={doProjeto} dias={14} />
            </dd>
          </div>
        </dl>

        {erro && (
          <p className="historico-erro" role="alert">
            {erro}
          </p>
        )}

        {aba === 'casos' && (
          <div className="evals-corpo">
            <div className="evals-lista">
              <select value={estado} onChange={(e) => setEstado(e.target.value as typeof estado)} aria-label="Resultado">
                <option value="todos">Todos os resultados</option>
                {(Object.keys(ESTADOS) as EstadoEval[]).map((id) => (
                  <option key={id} value={id}>
                    {ESTADOS[id].rotulo}
                  </option>
                ))}
              </select>
              {lista.length === 0 && <p className="painel-vazio">{evals.length ? 'Nada com esses filtros.' : 'Nenhuma resposta avaliada ainda.'}</p>}
              <ul>
                {lista.map((e) => (
                  <li key={e.id}>
                    <button type="button" className="evals-item" aria-current={atual?.id === e.id || undefined} onClick={() => setEscolhido(e.id)}>
                      <span className="evals-estado" data-estado={e.estado}>
                        <Icon nome={ESTADOS[e.estado].icone} tamanho={12} /> {ESTADOS[e.estado].rotulo}
                        {e.falhaCritica && ' · crítica'}
                      </span>
                      <span className="evals-item-pedido">{e.pedido}</span>
                      <span className="dica">
                        {[e.projeto ?? 'Sem projeto', e.cardId, quando(e.criadoEm)].filter(Boolean).join(' · ')}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
            <div className="evals-detalhe">
              {atual ? (
                <DetalheEval key={atual.id} resumo={atual} licao={licoes.find((l) => l.id === atual.licaoId) ?? null} />
              ) : (
                <p className="painel-vazio">Peça algo ao Claude Code num terminal da Bigorna. Quando ele responder, a nota aparece aqui.</p>
              )}
            </div>
          </div>
        )}

        {aba === 'criterios' && (
          <div className="evals-rolagem">
            <table className="evals-tabela">
              <thead>
                <tr>
                  <th>Critério</th>
                  <th>Passou</th>
                  <th>Falhou</th>
                  <th>Pendente</th>
                </tr>
              </thead>
              <tbody>
                {porCriterio(doProjeto).map(({ criterio, passou, falhou, pendente }) => (
                  <tr key={criterio.id}>
                    <td>
                      <strong>{criterio.nome}</strong>
                      {criterio.critico && <span className="chip">crítico</span>}
                      {criterio.automatico && <span className="chip">por regra</span>}
                      <p className="dica">{criterio.pergunta}</p>
                    </td>
                    <td className="numero">{passou}</td>
                    <td className="numero" data-falhou={falhou > 0 || undefined}>
                      {falhou}
                    </td>
                    <td className="numero">{pendente}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="dica">
              Contas sobre as últimas {LIMITES_EVALS.guardados} respostas. O juiz só reprova com um trecho literal que exista no turno; sem isso, o
              critério fica pendente para você.
            </p>
          </div>
        )}

        {aba === 'licoes' && (
          <div className="evals-rolagem">
            <p className="dica">
              Quando uma resposta reprova, o juiz propõe uma regra e um segundo juiz, que não viu a conversa, decide se ela entra no CLAUDE.md do
              projeto. Ficam até {LIMITES_EVALS.licoesAtivas} por projeto, para não pesar no contexto.
            </p>
            {doProjetoLicoes.length === 0 && <p className="painel-vazio">Nenhuma lição ainda.</p>}
            <ul className="evals-licoes">
              {doProjetoLicoes.map((l) => (
                <li key={l.id} data-estado={l.estado}>
                  <div>
                    <strong>{l.texto}</strong>
                    <span className="dica">
                      {[
                        l.projeto,
                        CRITERIOS.find((c) => c.id === l.criterio)?.nome,
                        quando(l.criadoEm),
                        l.reincidencias ? `o erro voltou ${l.reincidencias}x` : null,
                        l.estado === 'ativa' ? null : l.estado
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </span>
                  </div>
                  {l.estado === 'ativa' && (
                    <button type="button" className="botao" onClick={() => tentar(window.bigorna.evals.removerLicao(l.id))}>
                      Tirar do CLAUDE.md
                    </button>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}

        {aba === 'ajustes' && (
          <div className="evals-rolagem evals-ajustes">
            <label className="config-marcar">
              <input
                type="checkbox"
                checked={config.ligado}
                onChange={(e) => tentar(window.bigorna.evals.configurar({ ligado: e.target.checked }))}
              />
              <span>Avaliar as respostas do Claude Code</span>
            </label>
            <p className="dica">
              O juiz é um Claude Haiku num processo separado: sem ferramentas, sem CLAUDE.md, sem memória e sem ver a sessão. Ele usa a mesma conta
              do Claude Code da aba, então conta nos seus limites.
            </p>
            <label className="config-marcar">
              <input
                type="checkbox"
                checked={config.aprender}
                onChange={(e) => tentar(window.bigorna.evals.configurar({ aprender: e.target.checked }))}
              />
              <span>Gravar no CLAUDE.md as lições validadas</span>
            </label>
            <label>
              <span>Respostas avaliadas por dia, no máximo</span>
              <select
                value={config.limitePorDia}
                onChange={(e) => tentar(window.bigorna.evals.configurar({ limitePorDia: Number(e.target.value) }))}
              >
                {[...new Set([20, 50, 100, 200, 500, config.limitePorDia])]
                  .sort((a, b) => a - b)
                  .map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
              </select>
            </label>
            <p className="dica">
              O pedido, os passos e a resposta ficam no banco desta máquina, com o que parece credencial mascarado. Só as últimas{' '}
              {LIMITES_EVALS.guardados} são guardadas.
            </p>
          </div>
        )}
      </div>
    </div>,
    document.body
  )
}
