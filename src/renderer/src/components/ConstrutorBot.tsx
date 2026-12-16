import { useEffect, useState } from 'react'
import {
  ACOES_AUTOMACAO,
  COLUNAS,
  FORMATO_HORA,
  GATILHOS,
  ICONES_BOT,
  LIMITES_AUTOMACAO,
  type AcaoAutomacao,
  type Card,
  type Gatilho,
  type NovaAutomacao,
  type Projeto,
  type QuemMoveu
} from '../../../shared/api'
import { recadoDasTarefas } from '../../../shared/tarefas'
import { ACAO, GATILHO, QUEM, acaoPermitida, fraseDoBot, proximaVez, rotuloDaVez } from '../automacoes'
import { Icon } from './Icon'

interface ConstrutorBotProps {
  inicial: NovaAutomacao
  /** Editando um bot que já existe (muda os textos do botão). */
  editando: boolean
  projetos: Projeto[]
  cards: Card[]
  onSalvar: (bot: NovaAutomacao) => Promise<void>
  onCancelar: () => void
}

/**
 * Quando → Então → Ajustes, com a prévia do que o bot vai fazer ao lado.
 * O main valida tudo de novo; aqui é só para montar sem tropeço.
 */
export function ConstrutorBot({ inicial, editando, projetos, cards, onSalvar, onCancelar }: ConstrutorBotProps): React.JSX.Element {
  const [bot, setBot] = useState<NovaAutomacao>(inicial)
  const [agentes, setAgentes] = useState<string[]>([])
  const [salvando, setSalvando] = useState(false)
  const mudar = (parcial: Partial<NovaAutomacao>): void => setBot((b) => ({ ...b, ...parcial }))

  // Sugestões de agente: os do projeto escolhido, ou de todos.
  useEffect(() => {
    let vivo = true
    const alvos = bot.projetoId ? projetos.filter((p) => p.id === bot.projetoId) : projetos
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
  }, [bot.projetoId, projetos])

  const nomeProjeto = (id: string | null): string => (id ? (projetos.find((p) => p.id === id)?.nome ?? 'projeto removido') : 'qualquer projeto')

  const escolherGatilho = (g: Gatilho): void =>
    mudar({
      gatilho: g,
      coluna: g === 'movido' ? (bot.coluna ?? 'Em revisão') : null,
      hora: g === 'horario' ? (bot.hora ?? '09:00') : null,
      acao: acaoPermitida(g, bot.acao) ? bot.acao : 'tarefas'
    })
  const escolherAcao = (a: AcaoAutomacao): void =>
    mudar({ acao: a, alvo: a === bot.acao ? bot.alvo : '', confirmar: a === 'comando' ? true : a === 'tarefas' ? false : bot.confirmar })

  const precisaProjeto = bot.gatilho === 'horario' && (bot.acao === 'agente' || bot.acao === 'comando')
  const problema =
    bot.nome.trim() === ''
      ? 'Dê um nome ao bot'
      : bot.gatilho === 'horario' && !FORMATO_HORA.test(bot.hora ?? '')
        ? 'Escolha um horário'
        : bot.acao !== 'tarefas' && bot.alvo.trim() === ''
          ? bot.acao === 'agente'
            ? 'Escolha o agente'
            : bot.acao === 'comando'
              ? 'Escreva o comando'
              : 'Escreva o comentário'
          : precisaProjeto && !bot.projetoId
            ? 'No horário, escolha o projeto onde o bot roda'
            : null

  const frase = fraseDoBot(bot, nomeProjeto)
  const recado = recadoDasTarefas(cards, bot.projetoId)

  return (
    <form
      className="construtor"
      onSubmit={(e) => {
        e.preventDefault()
        if (problema || salvando) return
        setSalvando(true)
        onSalvar(bot).finally(() => setSalvando(false))
      }}
    >
      <div className="construtor-passos">
        <fieldset className="passo">
          <legend>
            <span className="passo-numero numero">1</span> Quando
          </legend>
          <div className="opcoes-bot" role="radiogroup" aria-label="Quando o bot age">
            {GATILHOS.map((g) => (
              <button key={g} type="button" role="radio" aria-checked={bot.gatilho === g} className="opcao-bot" onClick={() => escolherGatilho(g)}>
                <Icon nome={GATILHO[g].icone} tamanho={18} />
                <strong>{GATILHO[g].titulo}</strong>
                <span>{GATILHO[g].descricao}</span>
              </button>
            ))}
          </div>
          {bot.gatilho === 'horario' && (
            <div className="passo-campos">
              <label className="bot-campo">
                <span>Horário</span>
                <input type="time" value={bot.hora ?? ''} onChange={(e) => mudar({ hora: e.target.value })} />
              </label>
              <label className="config-marcar">
                <input type="checkbox" checked={bot.diasUteis} onChange={(e) => mudar({ diasUteis: e.target.checked })} />
                <span>Só de segunda a sexta</span>
              </label>
            </div>
          )}
          {bot.gatilho === 'movido' && (
            <div className="passo-campos">
              <label className="bot-campo">
                <span>Chegou na coluna</span>
                <select value={bot.coluna ?? ''} onChange={(e) => mudar({ coluna: e.target.value as NovaAutomacao['coluna'] })}>
                  {COLUNAS.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </label>
              <label className="bot-campo">
                <span>Movido por</span>
                <select value={bot.quem} onChange={(e) => mudar({ quem: e.target.value as QuemMoveu })}>
                  {(Object.keys(QUEM) as QuemMoveu[]).map((q) => (
                    <option key={q} value={q}>
                      {QUEM[q]}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          )}
          <div className="passo-campos">
            <label className="bot-campo">
              <span>{bot.gatilho === 'horario' ? 'Projeto' : 'Só no projeto'}</span>
              <select value={bot.projetoId ?? ''} onChange={(e) => mudar({ projetoId: e.target.value || null })}>
                <option value="">{precisaProjeto ? 'Escolha um projeto' : 'Qualquer projeto'}</option>
                {projetos.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.nome}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </fieldset>

        <fieldset className="passo">
          <legend>
            <span className="passo-numero numero">2</span> Então
          </legend>
          <div className="opcoes-bot" role="radiogroup" aria-label="O que o bot faz">
            {ACOES_AUTOMACAO.filter((a) => acaoPermitida(bot.gatilho, a)).map((a) => (
              <button key={a} type="button" role="radio" aria-checked={bot.acao === a} className="opcao-bot" onClick={() => escolherAcao(a)}>
                <Icon nome={ACAO[a].icone} tamanho={18} />
                <strong>{ACAO[a].titulo}</strong>
                <span>{ACAO[a].descricao}</span>
              </button>
            ))}
          </div>
          {bot.acao === 'agente' && (
            <label className="bot-campo">
              <span>Agente</span>
              <input value={bot.alvo} list="bot-agentes" placeholder="revisor-mentor" onChange={(e) => mudar({ alvo: e.target.value.trim() })} />
              <datalist id="bot-agentes">
                {agentes.map((a) => (
                  <option key={a} value={a} />
                ))}
              </datalist>
              <small>Um subagente de .claude/agents do projeto. Crie agentes em Contexto da IA.</small>
            </label>
          )}
          {bot.acao === 'comando' && (
            <label className="bot-campo">
              <span>Comando</span>
              <input className="bot-campo-mono" value={bot.alvo} maxLength={LIMITES_AUTOMACAO.comando} placeholder="npm install" onChange={(e) => mudar({ alvo: e.target.value })} />
              <small>Uma linha, no PowerShell da pasta do projeto. Roda numa aba que você vê.</small>
            </label>
          )}
          {bot.acao === 'comentar' && (
            <label className="bot-campo">
              <span>Comentário</span>
              <textarea rows={3} value={bot.alvo} maxLength={LIMITES_AUTOMACAO.comentario} onChange={(e) => mudar({ alvo: e.target.value })} />
            </label>
          )}
        </fieldset>

        <fieldset className="passo">
          <legend>
            <span className="passo-numero numero">3</span> Ajustes
          </legend>
          <div className="passo-campos">
            <label className="bot-campo bot-campo-largo">
              <span>Nome</span>
              <input value={bot.nome} maxLength={LIMITES_AUTOMACAO.nome} placeholder="Meu bot" onChange={(e) => mudar({ nome: e.target.value })} />
            </label>
            <label className="bot-campo">
              <span>Limite por dia</span>
              <input
                type="number"
                className="numero"
                min={LIMITES_AUTOMACAO.limiteDia[0]}
                max={LIMITES_AUTOMACAO.limiteDia[1]}
                value={bot.limiteDia}
                onChange={(e) => mudar({ limiteDia: Math.round(Number(e.target.value)) || 1 })}
              />
            </label>
          </div>
          <div className="icones-bot" role="radiogroup" aria-label="Ícone do bot">
            {ICONES_BOT.map((i) => (
              <button key={i} type="button" role="radio" aria-checked={bot.icone === i} aria-label={i} className="icone-bot" onClick={() => mudar({ icone: i })}>
                <Icon nome={i} tamanho={16} />
              </button>
            ))}
          </div>
          <label className="config-marcar" data-travado={bot.acao === 'comando' || undefined}>
            <input
              type="checkbox"
              checked={bot.acao === 'comando' ? true : bot.confirmar}
              disabled={bot.acao === 'comando'}
              onChange={(e) => mudar({ confirmar: e.target.checked })}
            />
            <span>{bot.acao === 'comando' ? 'Pede o seu sim antes de rodar (sempre, em comando)' : 'Pedir o meu sim antes de rodar'}</span>
          </label>
        </fieldset>
      </div>

      <aside className="previa-bot" aria-label="Prévia do bot">
        <span className="previa-bot-rotulo">Prévia</span>
        <div className="previa-bot-cabeca">
          <span className="bot-icone" aria-hidden="true">
            <Icon nome={bot.icone} tamanho={20} />
          </span>
          <strong>{bot.nome.trim() || 'Sem nome'}</strong>
        </div>
        <ol className="previa-bot-passos">
          <li>
            <Icon nome={GATILHO[bot.gatilho].icone} tamanho={14} />
            <span>{frase.quando}</span>
          </li>
          {bot.confirmar && (
            <li>
              <Icon nome="alerta" tamanho={14} />
              <span>pergunto antes, num aviso no canto da tela</span>
            </li>
          )}
          <li>
            <Icon nome={ACAO[bot.acao].icone} tamanho={14} />
            <span>{frase.entao}</span>
          </li>
          <li>
            <Icon nome="historico" tamanho={14} />
            <span>
              e anoto no registro. No máximo {bot.limiteDia} {bot.limiteDia === 1 ? 'vez' : 'vezes'} por dia.
            </span>
          </li>
        </ol>
        {bot.gatilho === 'horario' && bot.hora && FORMATO_HORA.test(bot.hora) && (
          <p className="previa-bot-nota">Próxima vez: {rotuloDaVez(proximaVez(bot.hora, bot.diasUteis, false))}. Só com o app aberto.</p>
        )}
        {bot.acao === 'tarefas' && (
          <div className="notificacao-falsa" aria-label="Como chega a notificação">
            <span className="notificacao-falsa-app">
              <Icon nome="raio" tamanho={12} /> Bigorna
            </span>
            <strong>{bot.nome.trim() || 'Sem nome'}</strong>
            <span>{recado.resumo}</span>
            <small>{recado.texto.split('\n')[0]}</small>
          </div>
        )}
        {bot.acao === 'comando' && bot.alvo.trim() && (
          <pre className="previa-bot-terminal">
            <span>PS {bot.projetoId ? nomeProjeto(bot.projetoId) : "projeto"}&gt;</span> {bot.alvo.trim()}
          </pre>
        )}
        <div className="previa-bot-acoes">
          {problema && <small className="previa-bot-falta">{problema}</small>}
          <button type="button" className="botao" onClick={onCancelar}>
            Cancelar
          </button>
          <button type="submit" className="botao botao-brasa" disabled={problema !== null || salvando}>
            <Icon nome={editando ? 'check' : 'raio'} tamanho={14} /> {editando ? 'Salvar bot' : 'Criar e ligar'}
          </button>
        </div>
      </aside>
    </form>
  )
}
