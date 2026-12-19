import { useCallback, useEffect, useRef, useState } from 'react'
import { PainelPrevia } from '../components/PainelPrevia'
import type { ConversaAntiga, EstadoIa, Projeto, SessaoIa } from '../../../shared/api'
import { HistoricoConversas } from '../components/HistoricoConversas'
import { LinhaCheckpoints } from '../components/LinhaCheckpoints'
import { PainelRevisao } from '../components/PainelRevisao'
import { SeletorPrompts } from '../components/SeletorPrompts'
import { EVENTO_PROMPTS, colarNoTerminal, definirAtalhosDePrompt } from '../terminais'
import { atalhoDoEvento, extrairVariaveis, type Prompt } from '../../../shared/prompts'
import { usePreferencias } from '../preferencias'
import { Icon } from '../components/Icon'
import { PainelTerminal } from '../components/PainelTerminal'
import { ROTULO_IA, mensagemDeErro, quando, useCard, useCards, usePerfis, usePrompts, useProjetos, useSessoesIa } from '../dados'
import { Ilustracao } from '../components/Ilustracao'

export interface Aba {
  chave: number
  cardId: string | null
  /** Roda o Claude Code assim que o shell abrir (veio do botão Começar no terminal). */
  iniciarClaude: boolean
  /** Perfil de conta do Claude Code nesta aba (null = Padrão, undefined = o do card). Trocar de perfil abre aba nova. */
  perfilId: string | null | undefined
  /** Aba de uma automação: roda o agente do disparo e não conta como a aba do card. */
  disparoId?: number
  /** Aba que retoma uma conversa antiga (claude --resume); também não conta como a aba do card. */
  retomarId?: string
  /** Aba livre aberta num projeto (o shell abre na pasta dele). Aba de card segue o projeto do card. */
  projetoId?: string | null
}

interface WorkspaceProps {
  ativo: boolean
  abas: Aba[]
  abaAtiva: number | null
  onAtivar: (chave: number) => void
  onFechar: (chave: number) => void
  /** Terminal novo na pasta do projeto (null = pasta pessoal). */
  onNova: (projetoId: string | null) => void
  onRetomar: (conversa: ConversaAntiga) => void
  onVerCard: (cardId: string) => void
  /** Leva à aba Prompts do Contexto da IA. */
  onGerenciarPrompts: () => void
  /** Modo foco ligado: o main silencia os avisos se a pessoa quiser. */
  modoFoco: boolean
  /** Ativa a aba e mostra a tela do terminal (clique numa notificação). */
  onMostrarAba: (chave: number) => void
}

/**
 * A tela onde o dev passa o dia: o card à esquerda e o terminal à direita.
 * Todas as abas ficam montadas, para nenhum shell morrer ao trocar de aba.
 */
export function Workspace({
  ativo,
  abas,
  abaAtiva,
  onAtivar,
  onFechar,
  onNova,
  onRetomar,
  onVerCard,
  onGerenciarPrompts,
  modoFoco,
  onMostrarAba
}: WorkspaceProps): React.JSX.Element {
  const cards = useCards()
  const sessoes = useSessoesIa()
  const perfis = usePerfis()
  // Aba → sessão do main, para casar com o status que chega dos hooks.
  const [terminais, setTerminais] = useState<Record<number, number | null>>({})
  const [previa, setPrevia] = useState(() => localStorage.getItem('bigorna.previa.aberta') === '1')
  const projetos = useProjetos()
  const [erro, setErro] = useState<string | null>(null)
  const [historico, setHistorico] = useState(false)
  const fecharHistorico = useCallback(() => setHistorico(false), [])
  const [checkpoints, setCheckpoints] = useState(false)
  const fecharCheckpoints = useCallback(() => setCheckpoints(false), [])
  // Aba em revisão (id da sessão do main). Abre sozinha quando a IA termina uma tarefa que mudou arquivos.
  const [revisando, setRevisando] = useState<number | null>(null)
  const fecharRevisao = useCallback(() => setRevisando(null), [])
  const { revisaoAutomatica } = usePreferencias()
  useEffect(() => {
    if (!revisaoAutomatica) return
    return window.bigorna.revisao.aoFicarPronta((terminalId) => setRevisando(terminalId))
  }, [revisaoAutomatica])
  // Conta ao main qual sessão está na tela: aviso do que a pessoa já vê não aparece.
  const terminalNaTela = ativo && abaAtiva !== null ? (terminais[abaAtiva] ?? null) : null
  useEffect(() => {
    window.bigorna.avisos.informarTela({ terminalVisivel: terminalNaTela, modoFoco })
  }, [terminalNaTela, modoFoco])

  // Clique numa notificação: a aba da tarefa (e a revisão, se pediu), senão o card.
  const destinoRef = useRef({ terminais, onMostrarAba, onVerCard })
  destinoRef.current = { terminais, onMostrarAba, onVerCard }
  useEffect(() => {
    return window.bigorna.avisos.aoAbrir(({ terminalId, cardId, revisao }) => {
      const { terminais: mapa, onMostrarAba: mostrar, onVerCard: verCard } = destinoRef.current
      const chave = terminalId === null ? undefined : Object.entries(mapa).find(([, id]) => id === terminalId)?.[0]
      if (chave !== undefined) {
        mostrar(Number(chave))
        if (revisao && terminalId !== null) setRevisando(terminalId)
      } else if (cardId) verCard(cardId)
    })
  }, [])

  const alternarPrevia = (aberta: boolean): void => {
    localStorage.setItem('bigorna.previa.aberta', aberta ? '1' : '0')
    setPrevia(aberta)
  }

  const sessaoDaAba = (chave: number): SessaoIa | null => {
    const terminal = terminais[chave]
    if (terminal === undefined || terminal === null) return null
    return sessoes.find((s) => s.terminalId === terminal) ?? null
  }
  const estadoDaAba = (chave: number): EstadoIa | null => sessaoDaAba(chave)?.estado ?? null

  const ativa = abas.find((a) => a.chave === abaAtiva) ?? null

  // De que projeto é cada aba: o do card, o escolhido ao abrir, ou nenhum.
  // Projeto removido com aba aberta cai na pasta pessoal.
  const idsProjetos = new Set(projetos.map((p) => p.id))
  const projetoDaAba = (aba: Aba): string | null => {
    const card = aba.cardId ? cards?.find((c) => c.id === aba.cardId) : undefined
    const id = aba.cardId ? (card?.projetoId ?? null) : (aba.projetoId ?? null)
    return id && idsProjetos.has(id) ? id : null
  }
  const projetoAtual = ativa ? projetoDaAba(ativa) : null
  const abasVisiveis = abas.filter((a) => projetoDaAba(a) === projetoAtual)

  // Última aba usada em cada projeto, para voltar a ela ao trocar de projeto.
  const ultimaAba = useRef(new Map<string | null, number>())
  if (ativa) ultimaAba.current.set(projetoAtual, ativa.chave)

  const temPessoal = projetos.length === 0 || abas.some((a) => projetoDaAba(a) === null)
  const faixa: (string | null)[] = [...(temPessoal ? [null] : []), ...projetos.map((p) => p.id)]

  const irParaProjeto = (projetoId: string | null): void => {
    const doProjeto = abas.filter((a) => projetoDaAba(a) === projetoId)
    const lembrada = ultimaAba.current.get(projetoId)
    const destino = doProjeto.find((a) => a.chave === lembrada) ?? doProjeto.at(-1)
    if (destino) onAtivar(destino.chave)
    else onNova(projetoId)
  }

  const adicionarProjeto = (): void => {
    setErro(null)
    window.bigorna.projetos
      .adicionar()
      .then((novo) => novo && irParaProjeto(novo.id))
      .catch((e: unknown) => setErro(mensagemDeErro(e)))
  }

  // Ctrl+Alt+←/→ passam pelos projetos (o terminal deixa a tecla passar).
  const irParaProjetoRef = useRef(irParaProjeto)
  irParaProjetoRef.current = irParaProjeto
  const faixaRef = useRef({ faixa, projetoAtual })
  faixaRef.current = { faixa, projetoAtual }
  useEffect(() => {
    if (!ativo) return
    const aoTeclar = (evento: KeyboardEvent): void => {
      if (!evento.ctrlKey || !evento.altKey || (evento.key !== 'ArrowLeft' && evento.key !== 'ArrowRight')) return
      const { faixa: lista, projetoAtual: atual } = faixaRef.current
      if (lista.length < 2) return
      evento.preventDefault()
      const posicao = Math.max(lista.indexOf(atual), 0)
      const passo = evento.key === 'ArrowLeft' ? -1 : 1
      irParaProjetoRef.current(lista[(posicao + passo + lista.length) % lista.length])
    }
    window.addEventListener('keydown', aoTeclar)
    return () => window.removeEventListener('keydown', aoTeclar)
  }, [ativo])

  // Biblioteca de prompts: os do projeto da aba e os globais.
  const prompts = usePrompts(projetoAtual)
  const [seletor, setSeletor] = useState<{ terminalId: number; inicial: Prompt | null } | null>(null)
  const fecharSeletor = useCallback(() => setSeletor(null), [])
  useEffect(() => {
    definirAtalhosDePrompt((prompts ?? []).flatMap((p) => (p.atalho ? [p.atalho] : [])))
  }, [prompts])
  const terminalAtivo = ativa ? (terminais[ativa.chave] ?? null) : null
  const promptsRef = useRef({ prompts, terminalAtivo })
  promptsRef.current = { prompts, terminalAtivo }
  useEffect(() => {
    const abrir = (): void => {
      const { terminalAtivo: id } = promptsRef.current
      if (id !== null) setSeletor({ terminalId: id, inicial: null })
    }
    window.addEventListener(EVENTO_PROMPTS, abrir)
    if (!ativo) return () => window.removeEventListener(EVENTO_PROMPTS, abrir)
    const aoTeclar = (evento: KeyboardEvent): void => {
      const { prompts: lista, terminalAtivo: id } = promptsRef.current
      if (id === null || evento.repeat) return
      if (evento.ctrlKey && evento.shiftKey && !evento.altKey && evento.code === 'Space') {
        evento.preventDefault()
        setSeletor((atual) => (atual ? null : { terminalId: id, inicial: null }))
        return
      }
      const atalho = atalhoDoEvento(evento)
      const prompt = atalho ? lista?.find((p) => p.atalho === atalho) : undefined
      if (!prompt) return
      evento.preventDefault()
      // Sem variáveis vai direto; com variáveis (ou se a aba não aceita colagem) abre para perguntar ou avisar.
      if (extrairVariaveis(prompt.texto).length === 0 && colarNoTerminal(id, prompt.texto, true) === 'ok') return
      setSeletor({ terminalId: id, inicial: prompt })
    }
    window.addEventListener('keydown', aoTeclar)
    return () => {
      window.removeEventListener(EVENTO_PROMPTS, abrir)
      window.removeEventListener('keydown', aoTeclar)
    }
  }, [ativo])

  return (
    <section className="tela tela-terminal tela-larga">
      <header className="workspace-topo">
        <FaixaProjetos
          itens={faixa.map((id) => {
            const doProjeto = abas.filter((a) => projetoDaAba(a) === id)
            const estados = doProjeto.map((a) => estadoDaAba(a.chave))
            return {
              id,
              projeto: projetos.find((p) => p.id === id) ?? null,
              terminais: doProjeto.length,
              estado: estados.includes('trabalhando') ? 'trabalhando' : estados.includes('esperando') ? 'esperando' : null
            }
          })}
          atual={projetoAtual}
          onEscolher={irParaProjeto}
          onAdicionar={adicionarProjeto}
        />
        {erro && (
          <p className="aviso" role="alert">
            {erro}
            <button type="button" className="aviso-fechar" onClick={() => setErro(null)} aria-label="Fechar aviso">
              <Icon nome="fechar" tamanho={12} />
            </button>
          </p>
        )}
        <div className="workspace-abas" role="tablist" aria-label="Terminais deste projeto">
          {abasVisiveis.map((aba) => {
            const card = aba.cardId ? cards?.find((c) => c.id === aba.cardId) : undefined
            const estado = estadoDaAba(aba.chave)
            const perfil = aba.perfilId ? perfis.find((p) => p.id === aba.perfilId)?.nome : undefined
            return (
              <div key={aba.chave} className="workspace-aba" data-ativa={aba.chave === abaAtiva || undefined}>
                <button
                  type="button"
                  role="tab"
                  aria-selected={aba.chave === abaAtiva}
                  className="workspace-aba-botao"
                  onClick={() => onAtivar(aba.chave)}
                  title={card ? `${card.id}: ${card.titulo}` : 'Terminal livre'}
                >
                  <span
                    className="brasa-ponto"
                    data-estado={estado === 'trabalhando' || estado === 'esperando' ? estado : 'apagada'}
                    aria-hidden="true"
                  />
                  <span className="workspace-aba-rotulo">{card ? `${card.id} · ${card.titulo}` : 'Terminal'}</span>
                  {perfil && <span className="chip workspace-aba-perfil">{perfil}</span>}
                  {aba.disparoId !== undefined && <span className="chip workspace-aba-perfil">automação</span>}
                  {aba.retomarId !== undefined && <span className="chip workspace-aba-perfil">retomada</span>}
                  {estado && <span className="sr-only">{ROTULO_IA[estado]}</span>}
                </button>
                <button
                  type="button"
                  className="icone-botao icone-botao-mini"
                  onClick={() => onFechar(aba.chave)}
                  aria-label="Fechar aba e encerrar o shell"
                  title="Fechar aba (encerra o shell)"
                >
                  <Icon nome="fechar" tamanho={12} />
                </button>
              </div>
            )
          })}
          <button
            type="button"
            className="botao workspace-botao-previa"
            aria-pressed={historico}
            onClick={() => setHistorico((h) => !h)}
            title="Conversas antigas do Claude Code, para retomar"
          >
            <Icon nome="historico" tamanho={14} /> Histórico
          </button>
          <button
            type="button"
            className="botao workspace-botao-previa"
            aria-pressed={checkpoints}
            onClick={() => setCheckpoints((c) => !c)}
            title="Checkpoints deste projeto: criar, ver e voltar"
          >
            <Icon nome="marco" tamanho={14} /> Checkpoints
          </button>
          <button
          type="button"
          className="botao workspace-botao-previa"
          aria-pressed={previa}
          onClick={() => alternarPrevia(!previa)}
          title="Prévia do servidor local ao lado do terminal"
        >
          <Icon nome="globo" tamanho={14} /> Prévia
        </button>
        <button
          type="button"
          className="icone-botao"
          onClick={() => onNova(projetoAtual)}
          aria-label="Novo terminal neste projeto"
          title="Novo terminal neste projeto"
        >
            <Icon nome="mais" tamanho={16} />
          </button>
        </div>
      </header>

      {abas.length === 0 && (
        <div className="workspace-vazio">
          <Ilustracao nome="forja" tamanho="grande" />
          <h2>Nenhum terminal aberto</h2>
          <p>Escolha um projeto acima, use o + para adicionar uma pasta, ou abra um card no Sprint e aperte Começar no terminal.</p>
          <div className="workspace-vazio-acoes">
            <button type="button" className="botao botao-brasa" onClick={() => onNova(projetoAtual)}>
              Abrir terminal
            </button>
            <button type="button" className="botao" onClick={() => setHistorico(true)}>
              <Icon nome="historico" tamanho={14} /> Retomar uma conversa
            </button>
          </div>
        </div>
      )}

      <div className="workspace-corpo" data-com-card={Boolean(ativa?.cardId) || undefined} data-com-previa={(previa && abas.length > 0) || undefined}>
        {ativa?.cardId && <ResumoCard cardId={ativa.cardId} estado={estadoDaAba(ativa.chave)} onVerCard={onVerCard} />}
        <div className="workspace-terminais">
          {abas.map((aba) => (
            <div key={aba.chave} className="workspace-terminal" hidden={aba.chave !== abaAtiva}>
              <PainelTerminal
                ativo={ativo && aba.chave === abaAtiva}
                cardId={aba.cardId}
                projetoId={aba.cardId ? null : (aba.projetoId ?? null)}
                perfilId={aba.perfilId}
                disparoId={aba.disparoId}
                iniciarClaude={aba.iniciarClaude}
                retomarId={aba.retomarId}
                estadoIa={estadoDaAba(aba.chave)}
                uso={sessaoDaAba(aba.chave)?.uso ?? null}
                onSessao={(terminal) => setTerminais((atual) => ({ ...atual, [aba.chave]: terminal }))}
                onRevisar={setRevisando}
              />
            </div>
          ))}
        </div>
        {previa && abas.length > 0 && <PainelPrevia ativo={ativo} onFechar={() => alternarPrevia(false)} />}
      </div>
      <PainelRevisao terminalId={revisando} onFechar={fecharRevisao} />
      {seletor && (
        <SeletorPrompts
          key={`${seletor.terminalId}-${seletor.inicial?.id ?? ''}`}
          terminalId={seletor.terminalId}
          prompts={prompts ?? []}
          inicial={seletor.inicial}
          onFechar={fecharSeletor}
          onGerenciar={() => {
            setSeletor(null)
            onGerenciarPrompts()
          }}
        />
      )}
      <LinhaCheckpoints
        aberto={ativo && checkpoints}
        projeto={projetos.find((p) => p.id === projetoAtual) ?? null}
        onFechar={fecharCheckpoints}
      />
      <HistoricoConversas
        aberto={ativo && historico}
        onFechar={fecharHistorico}
        onRetomar={(conversa) => {
          setHistorico(false)
          onRetomar(conversa)
        }}
      />
    </section>
  )
}

interface ItemFaixa {
  /** null = pasta pessoal (terminais fora de projeto). */
  id: string | null
  projeto: Projeto | null
  terminais: number
  estado: EstadoIa | null
}

interface FaixaProjetosProps {
  itens: ItemFaixa[]
  atual: string | null
  onEscolher: (projetoId: string | null) => void
  onAdicionar: () => void
}

/** Um projeto por aba, ao redor do terminal: trocar de projeto é trocar de pasta. */
function FaixaProjetos({ itens, atual, onEscolher, onAdicionar }: FaixaProjetosProps): React.JSX.Element {
  return (
    <nav className="faixa-projetos" aria-label="Projetos">
      <ul role="tablist" aria-label="Projetos">
        {itens.map((item) => {
          const nome = item.projeto?.nome ?? 'Pasta pessoal'
          const ativo = item.id === atual
          return (
            <li key={item.id ?? 'pessoal'}>
              <button
                type="button"
                role="tab"
                aria-selected={ativo}
                className="faixa-projeto"
                data-ativo={ativo || undefined}
                onClick={() => onEscolher(item.id)}
                title={item.projeto ? `${item.projeto.pasta}\nCtrl+Alt+← e → trocam de projeto` : 'Terminais na sua pasta de usuário'}
              >
                <Icon nome={item.projeto ? 'pasta' : 'home'} tamanho={14} />
                <span className="faixa-projeto-nome">{nome}</span>
                {item.estado && (
                  <span className="brasa-ponto" data-estado={item.estado} aria-label={ROTULO_IA[item.estado]} />
                )}
                {item.terminais > 0 && (
                  <span className="faixa-projeto-contador" aria-label={`${item.terminais} terminais abertos`}>
                    {item.terminais}
                  </span>
                )}
              </button>
            </li>
          )
        })}
      </ul>
      <button type="button" className="faixa-projeto-novo" onClick={onAdicionar} aria-label="Adicionar projeto" title="Adicionar uma pasta de projeto">
        <Icon nome="mais" tamanho={14} />
        <span>Projeto</span>
      </button>
    </nav>
  )
}

interface ResumoCardProps {
  cardId: string
  estado: EstadoIa | null
  onVerCard: (cardId: string) => void
}

/** O card ao lado do terminal: o que importa para trabalhar, sem sair da tela. */
function ResumoCard({ cardId, estado, onVerCard }: ResumoCardProps): React.JSX.Element {
  const { detalhe } = useCard(cardId)
  if (!detalhe) return <aside className="resumo-card" />
  const { card, subtarefas, eventos } = detalhe
  const criterios = card.criterios.split('\n').filter(Boolean)
  const ultimoProgresso = [...eventos].reverse().find((e) => e.tipo === 'progresso')
  const atividade = eventos.filter((e) => e.tipo === 'comando' || e.tipo === 'arquivo').slice(-6)

  return (
    <aside className="resumo-card" aria-label="Card desta aba">
      <header>
        <span className="kcard-id">{card.id}</span>
        <span className="chip">{card.coluna}</span>
      </header>
      <h2>{card.titulo}</h2>
      {estado && (
        <span className="brasa" data-estado={estado === 'terminou' ? 'apagada' : estado}>
          <span className="brasa-ponto" aria-hidden="true" />
          <span>{ROTULO_IA[estado]}</span>
        </span>
      )}

      {criterios.length > 0 && (
        <section>
          <h4>Critérios de aceite</h4>
          <ul className="resumo-lista">
            {criterios.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
        </section>
      )}

      {subtarefas.length > 0 && (
        <section>
          <h4>
            Subtarefas <span className="contador">{`${subtarefas.filter((s) => s.feita).length} de ${subtarefas.length}`}</span>
          </h4>
          <ul className="subtarefas">
            {subtarefas.map((s) => (
              <li key={s.id} data-feita={s.feita || undefined}>
                <label>
                  <input
                    type="checkbox"
                    checked={s.feita}
                    onChange={(e) => void window.bigorna.kanban.marcarSubtarefa(s.id, e.target.checked)}
                  />
                  <span>{s.titulo}</span>
                </label>
              </li>
            ))}
          </ul>
        </section>
      )}

      {ultimoProgresso && (
        <section>
          <h4>Último progresso</h4>
          <p className="resumo-progresso">
            {ultimoProgresso.texto}
            <time dateTime={ultimoProgresso.criadoEm}>{quando(ultimoProgresso.criadoEm)}</time>
          </p>
        </section>
      )}

      {atividade.length > 0 && (
        <section>
          <h4>O que a IA fez</h4>
          <ol className="linha-tempo">
            {atividade.map((e) => (
              <li key={e.id} className="lt-codigo">
                <span className="lt-codigo-rotulo">{e.tipo === 'comando' ? '$' : '✎'}</span>
                <code>{e.texto}</code>
              </li>
            ))}
          </ol>
        </section>
      )}

      <button type="button" className="botao" onClick={() => onVerCard(card.id)}>
        Abrir card no Sprint
      </button>
    </aside>
  )
}
