import { useEffect, useState } from 'react'
import {
  COLUNAS,
  LIMITES_AUTOMACAO,
  type Automacao,
  type EstadoDisparo,
  type NovaAutomacao,
  type QuemMoveu
} from '../../../shared/api'
import { Icon } from '../components/Icon'
import { TopBar } from '../components/TopBar'
import { mensagemDeErro, quando, useAutomacoes, useProjetos } from '../dados'
import { Ilustracao } from '../components/Ilustracao'

const QUEM: Record<QuemMoveu, string> = { qualquer: 'qualquer um', voce: 'você', ia: 'a IA' }

const ESTADO: Record<EstadoDisparo, string> = {
  pendente: 'esperando você',
  executado: 'rodou',
  recusado: 'recusado',
  limite: 'limite do dia',
  erro: 'erro'
}

const SUGERIDA: NovaAutomacao = {
  nome: 'Revisão com o mentor',
  coluna: 'Em revisão',
  projetoId: null,
  quem: 'qualquer',
  acao: 'agente',
  alvo: 'revisor-mentor',
  confirmar: true,
  limiteDia: 5
}

const VAZIA: NovaAutomacao = { ...SUGERIDA, nome: '', alvo: '' }

interface AutomacoesProps {
  onVerCard: (cardId: string) => void
}

/** Regras quando, se, então: criar, ligar, desligar e ver cada disparo. */
export function Automacoes({ onVerCard }: AutomacoesProps): React.JSX.Element {
  const { automacoes, disparos } = useAutomacoes()
  const projetos = useProjetos()
  const [nova, setNova] = useState<NovaAutomacao>(VAZIA)
  const [agentes, setAgentes] = useState<string[]>([])
  const [erro, setErro] = useState<string | null>(null)

  // Sugestões de agente: os do projeto escolhido, ou de todos os projetos.
  useEffect(() => {
    let vivo = true
    const alvos = nova.projetoId ? projetos.filter((p) => p.id === nova.projetoId) : projetos
    Promise.all(alvos.map((p) => window.bigorna.contexto.ler(p.id).catch(() => null)))
      .then((lidos) => {
        if (!vivo) return
        const nomes = lidos.flatMap((c) => c?.agentes.filter((a) => a.existe).map((a) => a.caminho.replace(/^.*\//, '').replace(/\.md$/, '')) ?? [])
        setAgentes([...new Set(nomes)])
      })
      .catch(() => undefined)
    return () => {
      vivo = false
    }
  }, [nova.projetoId, projetos])

  const tentar = (acao: Promise<unknown>, depois?: () => void): void => {
    setErro(null)
    acao.then(() => depois?.()).catch((e: unknown) => setErro(mensagemDeErro(e)))
  }

  const nomeProjeto = (id: string | null): string => (id ? (projetos.find((p) => p.id === id)?.nome ?? 'projeto removido') : 'qualquer projeto')
  const frase = (a: Automacao | NovaAutomacao): string =>
    `Quando um card de ${nomeProjeto(a.projetoId)} for para ${a.coluna}, movido por ${QUEM[a.quem]}, ` +
    (a.acao === 'agente' ? `rodar o agente ${a.alvo || '(escolha um)'}.` : 'comentar no card.')
  const mudar = (parcial: Partial<NovaAutomacao>): void => setNova((n) => ({ ...n, ...parcial }))
  const valida = nova.nome.trim() !== '' && nova.alvo.trim() !== ''

  return (
    <section className="tela">
      <TopBar
        titulo="Automações"
        subtitulo="Quando um card muda de coluna, a Bigorna chama um agente ou comenta. Com confirmação, limite por dia e registro."
      />

      {erro && (
        <p className="aviso" role="alert">
          {erro}
        </p>
      )}

      <article className="painel config-secao">
        <header className="painel-cabecalho">
          <h3>Regras</h3>
          <span className="numero">{automacoes.length}</span>
        </header>
        {automacoes.length === 0 ? (
          <div className="automacao-vazia">
            <Ilustracao nome="engrenagens" />
            <p className="painel-vazio">Nenhuma regra ainda.</p>
            <button type="button" className="botao" onClick={() => setNova(SUGERIDA)}>
              <Icon nome="raio" tamanho={14} /> Usar a sugerida: revisor mentor em Em revisão
            </button>
          </div>
        ) : (
          <ul className="automacoes-lista">
            {automacoes.map((a) => (
              <li key={a.id} data-desligada={!a.ligada || undefined}>
                <label className="config-marcar" title={a.ligada ? 'Desligar' : 'Ligar'}>
                  <input type="checkbox" checked={a.ligada} onChange={(e) => tentar(window.bigorna.automacoes.ligar(a.id, e.target.checked))} />
                  <span className="sr-only">Ligada</span>
                </label>
                <div className="automacao-texto">
                  <strong>{a.nome}</strong>
                  <span>{frase(a)}</span>
                  {a.acao === 'comentar' && <code>{a.alvo}</code>}
                </div>
                <span className="chip" data-atencao={!a.confirmar || undefined}>
                  {a.confirmar ? 'pede confirmação' : 'roda sozinha'}
                </span>
                <span className="chip numero">
                  {a.hoje} de {a.limiteDia} hoje
                </span>
                <button
                  type="button"
                  className="icone-botao"
                  onClick={() => tentar(window.bigorna.automacoes.remover(a.id))}
                  aria-label={`Remover a automação ${a.nome}`}
                  title="Remover (o registro dos disparos vai junto)"
                >
                  <Icon nome="lixeira" tamanho={14} />
                </button>
              </li>
            ))}
          </ul>
        )}
      </article>

      <article className="painel config-secao">
        <header className="painel-cabecalho">
          <h3>Nova regra</h3>
        </header>
        <form
          className="agente-form automacao-form"
          onSubmit={(e) => {
            e.preventDefault()
            if (valida) tentar(window.bigorna.automacoes.criar(nova), () => setNova(VAZIA))
          }}
        >
          <label>
            <span>Nome</span>
            <input value={nova.nome} maxLength={LIMITES_AUTOMACAO.nome} placeholder="Revisão com o mentor" onChange={(e) => mudar({ nome: e.target.value })} />
          </label>
          <div className="mcps-campos">
            <label>
              <span>Quando o card for para</span>
              <select value={nova.coluna} onChange={(e) => mudar({ coluna: e.target.value as NovaAutomacao['coluna'] })}>
                {COLUNAS.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span>Movido por</span>
              <select value={nova.quem} onChange={(e) => mudar({ quem: e.target.value as QuemMoveu })}>
                {(Object.keys(QUEM) as QuemMoveu[]).map((q) => (
                  <option key={q} value={q}>
                    {QUEM[q]}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="mcps-campos">
            <label>
              <span>Se o card for do projeto</span>
              <select value={nova.projetoId ?? ''} onChange={(e) => mudar({ projetoId: e.target.value || null })}>
                <option value="">Qualquer projeto</option>
                {projetos.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.nome}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span>Então</span>
              <select value={nova.acao} onChange={(e) => mudar({ acao: e.target.value as NovaAutomacao['acao'], alvo: '' })}>
                <option value="agente">Rodar um agente do projeto</option>
                <option value="comentar">Comentar no card</option>
              </select>
            </label>
          </div>
          {nova.acao === 'agente' ? (
            <label>
              <span>Agente</span>
              <input value={nova.alvo} list="automacao-agentes" placeholder="revisor-mentor" onChange={(e) => mudar({ alvo: e.target.value.trim() })} />
              <datalist id="automacao-agentes">
                {agentes.map((a) => (
                  <option key={a} value={a} />
                ))}
              </datalist>
              <small>
                Um subagente de .claude/agents no projeto do card. Ele abre numa aba nova do card, no modo de permissão do projeto.
                Crie agentes em Contexto da IA.
              </small>
            </label>
          ) : (
            <label>
              <span>Comentário</span>
              <textarea rows={3} value={nova.alvo} maxLength={LIMITES_AUTOMACAO.comentario} onChange={(e) => mudar({ alvo: e.target.value })} />
            </label>
          )}
          <div className="mcps-campos">
            <label className="config-marcar">
              <input type="checkbox" checked={nova.confirmar} onChange={(e) => mudar({ confirmar: e.target.checked })} />
              <span>Pedir minha confirmação antes de rodar</span>
            </label>
            <label>
              <span>Limite por dia</span>
              <input
                type="number"
                className="campo-numero numero"
                min={LIMITES_AUTOMACAO.limiteDia[0]}
                max={LIMITES_AUTOMACAO.limiteDia[1]}
                value={nova.limiteDia}
                onChange={(e) => mudar({ limiteDia: Math.round(Number(e.target.value)) || 1 })}
              />
            </label>
          </div>
          {!nova.confirmar && (
            <small className="alerta">Sem confirmação, a regra roda sozinha a cada movimento, até o limite do dia.</small>
          )}
          <p className="dica">{frase(nova)}</p>
          <div className="mcps-acoes">
            <button type="submit" className="botao botao-brasa" disabled={!valida}>
              <Icon nome="mais" tamanho={14} /> Criar regra
            </button>
          </div>
        </form>
      </article>

      <article className="painel config-secao">
        <header className="painel-cabecalho">
          <h3>Registro de disparos</h3>
        </header>
        {disparos.length === 0 ? (
          <p className="painel-vazio">Nenhum disparo ainda.</p>
        ) : (
          <ol className="registro">
            {disparos.map((d) => (
              <li key={d.id} data-estado={d.estado}>
                <time dateTime={d.criadoEm} title={new Date(d.criadoEm).toLocaleString('pt-BR')}>
                  {quando(d.criadoEm)}
                </time>
                <span className="registro-tipo">{ESTADO[d.estado]}</span>
                <span>
                  {d.nomeAutomacao}
                  {d.detalhe ? ` · ${d.detalhe}` : ''}
                </span>
                <button type="button" className="kcard-id registro-card" onClick={() => onVerCard(d.cardId)} title={d.tituloCard}>
                  {d.cardId}
                </button>
              </li>
            ))}
          </ol>
        )}
      </article>
    </section>
  )
}
