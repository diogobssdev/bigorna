import { useRef, useState } from 'react'
import type { Automacao, EstadoDisparo, NovaAutomacao } from '../../../shared/api'
import { ACAO, BOT_VAZIO, GATILHO, MODELOS, paraNova } from '../automacoes'
import { CartaoBot } from '../components/CartaoBot'
import { ConstrutorBot } from '../components/ConstrutorBot'
import { Icon } from '../components/Icon'
import { Ilustracao } from '../components/Ilustracao'
import { TopBar } from '../components/TopBar'
import { mensagemDeErro, quando, useAutomacoes, useCards, useProjetos } from '../dados'

const ESTADO: Record<EstadoDisparo, string> = {
  pendente: 'esperando você',
  executado: 'rodou',
  recusado: 'recusado',
  limite: 'limite do dia',
  erro: 'erro'
}

/** Receita curta do modelo, numa linha. */
const RECEITA_GATILHO: Record<NovaAutomacao['gatilho'], string> = { horario: 'horário', 'abrir-projeto': 'abrir projeto', movido: 'card movido' }

interface AutomacoesProps {
  onVerCard: (cardId: string) => void
}

/** O que está aberto no construtor: um bot novo (talvez de um modelo) ou um que já existe. */
type Construindo = { chave: number; inicial: NovaAutomacao; id: string | null } | null

/** Bots da oficina: modelos prontos, os seus bots, o construtor e o registro. */
export function Automacoes({ onVerCard }: AutomacoesProps): React.JSX.Element {
  const { automacoes, disparos } = useAutomacoes()
  const projetos = useProjetos()
  const cards = useCards() ?? []
  const [construindo, setConstruindo] = useState<Construindo>(null)
  const [erro, setErro] = useState<string | null>(null)
  const proximaChave = useRef(1)
  const construtorRef = useRef<HTMLElement>(null)

  const tentar = (acao: Promise<unknown>, depois?: () => void): Promise<void> => {
    setErro(null)
    return acao.then(() => depois?.()).catch((e: unknown) => setErro(mensagemDeErro(e)))
  }

  const nomeProjeto = (id: string | null): string => (id ? (projetos.find((p) => p.id === id)?.nome ?? 'projeto removido') : 'qualquer projeto')

  const abrirConstrutor = (inicial: NovaAutomacao, id: string | null = null): void => {
    setConstruindo({ chave: proximaChave.current++, inicial, id })
    // Espera o construtor montar antes de rolar até ele.
    requestAnimationFrame(() => construtorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }))
  }

  const salvar = async (bot: NovaAutomacao): Promise<void> => {
    const id = construindo?.id
    await tentar(id ? window.bigorna.automacoes.editar(id, bot) : window.bigorna.automacoes.criar(bot), () => setConstruindo(null))
  }

  const remover = (a: Automacao): void => {
    if (construindo?.id === a.id) setConstruindo(null)
    void tentar(window.bigorna.automacoes.remover(a.id))
  }

  const jaTem = (nome: string): boolean => automacoes.some((a) => a.nome === nome)
  const ligados = automacoes.filter((a) => a.ligada).length
  const rodaramHoje = automacoes.reduce((soma, a) => soma + a.hoje, 0)
  const esperando = disparos.filter((d) => d.estado === 'pendente').length

  return (
    <section className="tela">
      <TopBar
        titulo="Automações"
        subtitulo="Bots que cuidam do repetitivo: avisam das tarefas, chamam um agente ou rodam um comando. Sempre à vista, com limite por dia e registro."
      />

      {erro && (
        <p className="aviso" role="alert">
          {erro}
        </p>
      )}

      <div className="bots-resumo">
        <span>
          <strong className="numero">{ligados}</strong> {ligados === 1 ? 'bot ligado' : 'bots ligados'}
        </span>
        <span>
          <strong className="numero">{rodaramHoje}</strong> {rodaramHoje === 1 ? 'execução hoje' : 'execuções hoje'}
        </span>
        <span data-atencao={esperando > 0 || undefined}>
          <strong className="numero">{esperando}</strong> esperando o seu sim
        </span>
        <button type="button" className="botao botao-brasa" onClick={() => abrirConstrutor(BOT_VAZIO)}>
          <Icon nome="mais" tamanho={14} /> Novo bot
        </button>
      </div>

      <section className="bots-secao" aria-labelledby="modelos-titulo">
        <header className="bots-secao-cabecalho">
          <h3 id="modelos-titulo">Modelos prontos</h3>
          <span>Um clique liga. Dá para ajustar antes.</span>
        </header>
        <ul className="modelos">
          {MODELOS.map((m) => {
            const ativo = jaTem(m.bot.nome)
            return (
              <li key={m.id} className="modelo">
                <span className="bot-icone" aria-hidden="true">
                  <Icon nome={m.bot.icone} tamanho={20} />
                </span>
                <strong>{m.bot.nome}</strong>
                <p>{m.porque}</p>
                <span className="modelo-receita">
                  <Icon nome={GATILHO[m.bot.gatilho].icone} tamanho={12} />
                  {m.bot.gatilho === 'horario' ? `${m.bot.diasUteis ? 'dias úteis' : 'todo dia'} ${m.bot.hora}` : RECEITA_GATILHO[m.bot.gatilho]}
                  <Icon nome="seta" tamanho={12} />
                  <Icon nome={ACAO[m.bot.acao].icone} tamanho={12} />
                  {m.bot.acao === 'tarefas' ? 'tarefas' : m.bot.alvo}
                </span>
                <div className="modelo-acoes">
                  {ativo ? (
                    <span className="chip modelo-ativo">
                      <Icon nome="check" tamanho={12} /> Já está na oficina
                    </span>
                  ) : (
                    <>
                      <button type="button" className="botao botao-brasa" onClick={() => void tentar(window.bigorna.automacoes.criar(m.bot))}>
                        Ativar
                      </button>
                      <button type="button" className="botao botao-fantasma" onClick={() => abrirConstrutor(m.bot)}>
                        Ajustar antes
                      </button>
                    </>
                  )}
                </div>
              </li>
            )
          })}
        </ul>
      </section>

      {construindo && (
        <section className="bots-secao painel construtor-painel" ref={construtorRef} aria-labelledby="construtor-titulo">
          <header className="bots-secao-cabecalho">
            <h3 id="construtor-titulo">{construindo.id ? 'Ajustar bot' : 'Novo bot'}</h3>
          </header>
          <ConstrutorBot
            key={construindo.chave}
            inicial={construindo.inicial}
            editando={construindo.id !== null}
            projetos={projetos}
            cards={cards}
            onSalvar={salvar}
            onCancelar={() => setConstruindo(null)}
          />
        </section>
      )}

      <section className="bots-secao" aria-labelledby="bots-titulo">
        <header className="bots-secao-cabecalho">
          <h3 id="bots-titulo">Seus bots</h3>
          <span className="numero">{automacoes.length}</span>
        </header>
        {automacoes.length === 0 ? (
          <div className="painel automacao-vazia">
            <Ilustracao nome="engrenagens" />
            <p className="painel-vazio">Nenhum bot ainda. Ative um modelo acima ou monte o seu.</p>
          </div>
        ) : (
          <ul className="bots">
            {automacoes.map((a) => (
              <CartaoBot
                key={a.id}
                bot={a}
                nomeProjeto={nomeProjeto}
                onLigar={(ligada) => void tentar(window.bigorna.automacoes.ligar(a.id, ligada))}
                onEditar={() => abrirConstrutor(paraNova(a), a.id)}
                onRemover={() => remover(a)}
              />
            ))}
          </ul>
        )}
      </section>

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
                {d.cardId ? (
                  <button type="button" className="kcard-id registro-card" onClick={() => d.cardId && onVerCard(d.cardId)} title={d.tituloCard ?? undefined}>
                    {d.cardId}
                  </button>
                ) : (
                  <span className="kcard-id registro-card">{d.projetoId ? nomeProjeto(d.projetoId) : 'Sprint'}</span>
                )}
              </li>
            ))}
          </ol>
        )}
      </article>
    </section>
  )
}
