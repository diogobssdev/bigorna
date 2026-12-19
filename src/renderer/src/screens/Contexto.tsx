import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import type { ArquivoContexto, ContextoProjeto } from '../../../shared/api'
import { GerenciadorMcp } from '../components/GerenciadorMcp'
import { EditorPrompts } from '../components/EditorPrompts'
import { Icon } from '../components/Icon'
import { TopBar } from '../components/TopBar'
import {
  AGENTES_PRONTOS,
  FERRAMENTAS_AGENTE,
  agenteEmMarkdown,
  analisar,
  blocosSugeridos,
  diffLinhas,
  markdownEmAgente,
  nomeDeArquivo,
  resumirDiff,
  type Agente
} from '../contexto'
import { mensagemDeErro, useProjetos } from '../dados'
import { Ilustracao } from '../components/Ilustracao'

type Aba = 'claude' | 'agentes' | 'mcps' | 'prompts'

interface Pendente {
  caminho: string
  antes: string
  depois: string
}

/** Editor visual do contexto da IA: CLAUDE.md, regras e subagentes do projeto. */
export function Contexto({ abaInicial = null }: { abaInicial?: 'prompts' | null }): React.JSX.Element {
  const projetos = useProjetos()
  const [projetoId, setProjetoId] = useState<string | null>(null)
  const [contexto, setContexto] = useState<ContextoProjeto | null>(null)
  const [aba, setAba] = useState<Aba>(abaInicial ?? 'claude')
  const [erro, setErro] = useState<string | null>(null)
  const [pendente, setPendente] = useState<Pendente | null>(null)
  const [salvo, setSalvo] = useState<string | null>(null)

  useEffect(() => {
    if (!projetoId && projetos.length) setProjetoId(projetos[0].id)
    if (projetoId && !projetos.some((p) => p.id === projetoId)) setProjetoId(projetos[0]?.id ?? null)
  }, [projetos, projetoId])

  const carregar = useCallback(() => {
    if (!projetoId) {
      setContexto(null)
      return
    }
    setErro(null)
    window.bigorna.contexto
      .ler(projetoId)
      .then(setContexto)
      .catch((e: unknown) => {
        setContexto(null)
        setErro(mensagemDeErro(e))
      })
  }, [projetoId])

  useEffect(carregar, [carregar])

  const confirmarGravacao = async (): Promise<void> => {
    if (!pendente || !projetoId) return
    try {
      await window.bigorna.contexto.salvar(projetoId, pendente.caminho, pendente.depois)
      setSalvo(pendente.caminho)
      setPendente(null)
      carregar()
    } catch (e) {
      setErro(mensagemDeErro(e))
      setPendente(null)
    }
  }

  if (projetos.length === 0) {
    return (
      <section className="tela">
        <TopBar titulo="Contexto da IA" subtitulo="CLAUDE.md, regras, agentes e MCPs de cada projeto, com explicação de cada parte." />
        <div className="workspace-vazio painel">
          <Ilustracao nome="bigorna-faisca" tamanho="grande" />
          <h2>Nenhum projeto ainda</h2>
          <p>Adicione a pasta de um repositório para editar o contexto que o Claude Code lê nele.</p>
          <button type="button" className="botao botao-brasa" onClick={() => void window.bigorna.projetos.adicionar()}>
            Adicionar pasta
          </button>
        </div>
      </section>
    )
  }

  return (
    <section className="tela tela-larga">
      <TopBar titulo="Contexto da IA" subtitulo="O que o Claude Code lê antes de cada sessão. Tudo se soma; nada sobrescreve." />

      <div className="contexto-barra">
        <label className="contexto-projeto">
          <Icon nome="pasta" tamanho={16} />
          <select value={projetoId ?? ''} onChange={(e) => setProjetoId(e.target.value)} aria-label="Projeto">
            {projetos.map((p) => (
              <option key={p.id} value={p.id}>
                {p.nome}
              </option>
            ))}
          </select>
        </label>
        <div className="segmentos" role="tablist">
          <button type="button" role="tab" aria-selected={aba === 'claude'} onClick={() => setAba('claude')}>
            CLAUDE.md e regras
          </button>
          <button type="button" role="tab" aria-selected={aba === 'agentes'} onClick={() => setAba('agentes')}>
            Agentes
          </button>
          <button type="button" role="tab" aria-selected={aba === 'mcps'} onClick={() => setAba('mcps')}>
            MCPs
          </button>
          <button type="button" role="tab" aria-selected={aba === 'prompts'} onClick={() => setAba('prompts')}>
            Prompts
          </button>
        </div>
        {salvo && (
          <span className="contexto-salvo" role="status">
            <Icon nome="check" tamanho={14} /> {salvo} salvo
          </span>
        )}
      </div>

      {erro && aba !== 'prompts' && (
        <p className="aviso" role="alert">
          {erro}
        </p>
      )}

      {contexto && aba === 'claude' && (
        <EditorClaude
          key={contexto.projeto.id}
          contexto={contexto}
          onRevisar={(p) => {
            setSalvo(null)
            setPendente(p)
          }}
        />
      )}
      {contexto && aba === 'agentes' && (
        <ConstrutorAgentes
          key={contexto.projeto.id}
          contexto={contexto}
          onRevisar={(p) => {
            setSalvo(null)
            setPendente(p)
          }}
        />
      )}

      {contexto && aba === 'mcps' && (
        <GerenciadorMcp
          key={contexto.projeto.id}
          contexto={contexto}
          onRevisar={(p) => {
            setSalvo(null)
            setPendente(p)
          }}
        />
      )}

      {aba === 'prompts' && <EditorPrompts projeto={projetos.find((p) => p.id === projetoId) ?? null} />}

      {pendente && <RevisaoDiff pendente={pendente} onCancelar={() => setPendente(null)} onConfirmar={() => void confirmarGravacao()} />}
    </section>
  )
}

/* ───────────── CLAUDE.md e regras ───────────── */

const EXPLICACAO: Record<string, string> = {
  'CLAUDE.md': 'Regras do time para este projeto. Vai para o Git e vale para qualquer conta.',
  '.claude/CLAUDE.md': 'Mesmo papel do CLAUDE.md da raiz, guardado dentro da pasta .claude.',
  'CLAUDE.local.md': 'Suas notas deste projeto. Deixe no .gitignore: não é do time.'
}

interface EditorProps {
  contexto: ContextoProjeto
  onRevisar: (pendente: Pendente) => void
}

function EditorClaude({ contexto, onRevisar }: EditorProps): React.JSX.Element {
  const arquivos = useMemo(() => [...contexto.principais, ...contexto.regras], [contexto])
  const [caminho, setCaminho] = useState('CLAUDE.md')
  const [rascunhos, setRascunhos] = useState<Record<string, string>>({})
  const [novaRegra, setNovaRegra] = useState<{ nome: string; paths: string } | null>(null)
  const [extras, setExtras] = useState<ArquivoContexto[]>([])

  const todos = [...arquivos, ...extras.filter((e) => !arquivos.some((a) => a.caminho === e.caminho))]
  const atual = todos.find((a) => a.caminho === caminho) ?? todos[0]
  const texto = rascunhos[atual.caminho] ?? atual.conteudo
  const mudou = texto !== atual.conteudo
  const analise = useMemo(() => analisar(texto, contexto.deteccao), [texto, contexto.deteccao])
  const ehRegra = atual.caminho.startsWith('.claude/rules/')

  const escrever = (valor: string): void => setRascunhos((r) => ({ ...r, [atual.caminho]: valor }))

  const criarRegra = (): void => {
    if (!novaRegra) return
    const nome = nomeDeArquivo(novaRegra.nome)
    if (!nome) return
    const paths = novaRegra.paths
      .split(',')
      .map((p) => p.trim())
      .filter(Boolean)
    const conteudo = [
      ...(paths.length ? ['---', 'paths:', ...paths.map((p) => `  - "${p.replace(/"/g, '')}"`), '---', ''] : []),
      `# ${novaRegra.nome.trim()}`,
      '',
      '- Regra concreta para quando a IA mexer nesses arquivos.',
      ''
    ].join('\n')
    const novo: ArquivoContexto = { caminho: `.claude/rules/${nome}.md`, conteudo: '', existe: false }
    setExtras((e) => [...e, novo])
    setRascunhos((r) => ({ ...r, [novo.caminho]: conteudo }))
    setCaminho(novo.caminho)
    setNovaRegra(null)
  }

  return (
    <div className="contexto-grade">
      <nav className="contexto-arquivos" aria-label="Arquivos de contexto">
        <h4>Escopo do projeto</h4>
        {todos.map((a) => (
          <button
            key={a.caminho}
            type="button"
            className="contexto-arquivo"
            aria-current={a.caminho === atual.caminho || undefined}
            onClick={() => setCaminho(a.caminho)}
          >
            <span>{a.caminho.replace('.claude/rules/', 'regra: ')}</span>
            {!a.existe && <small>novo</small>}
            {(rascunhos[a.caminho] ?? a.conteudo) !== a.conteudo && <span className="ponto-mudou" title="Alterado" />}
          </button>
        ))}
        {novaRegra ? (
          <form
            className="contexto-nova-regra"
            onSubmit={(e) => {
              e.preventDefault()
              criarRegra()
            }}
          >
            <input autoFocus placeholder="Nome (ex.: api)" value={novaRegra.nome} onChange={(e) => setNovaRegra({ ...novaRegra, nome: e.target.value })} />
            <input
              placeholder='Caminhos (ex.: src/api/**)'
              value={novaRegra.paths}
              onChange={(e) => setNovaRegra({ ...novaRegra, paths: e.target.value })}
            />
            <div>
              <button type="submit" className="botao botao-brasa" disabled={!nomeDeArquivo(novaRegra.nome)}>
                Criar
              </button>
              <button type="button" className="botao" onClick={() => setNovaRegra(null)}>
                Cancelar
              </button>
            </div>
          </form>
        ) : (
          <button type="button" className="botao contexto-botao-regra" onClick={() => setNovaRegra({ nome: '', paths: '' })}>
            <Icon nome="mais" tamanho={14} /> Regra por caminho
          </button>
        )}
        <p className="contexto-nota">
          A IA lê do diretório mais alto até a pasta da sessão. Regras com <code>paths</code> só entram quando ela mexe naqueles arquivos.
        </p>
      </nav>

      <div className="contexto-editor">
        <header>
          <code>{atual.caminho}</code>
          <span className="dica">{ehRegra ? 'Regra: um tema por arquivo.' : EXPLICACAO[atual.caminho]}</span>
        </header>
        <textarea
          value={texto}
          spellCheck={false}
          aria-label={`Conteúdo de ${atual.caminho}`}
          placeholder="Arquivo vazio. Use os blocos ao lado para começar."
          onChange={(e) => escrever(e.target.value)}
        />
        <footer>
          <span className="dica numero">
            {analise.linhas} linhas · ~{analise.tokens} tokens
          </span>
          <button type="button" className="botao" disabled={!mudou} onClick={() => escrever(atual.conteudo)}>
            Descartar
          </button>
          <button
            type="button"
            className="botao botao-brasa"
            disabled={!mudou}
            onClick={() => onRevisar({ caminho: atual.caminho, antes: atual.conteudo, depois: texto })}
          >
            Revisar e salvar
          </button>
        </footer>
      </div>

      <aside className="contexto-analise" aria-label="Avaliação do arquivo">
        {!ehRegra && (
          <>
            <div className="nota" data-faixa={analise.nota >= 80 ? 'boa' : analise.nota >= 50 ? 'media' : 'baixa'}>
              <span className="numero">{analise.nota}</span>
              <small>de 100</small>
            </div>
            <div className="medidor" title={`${analise.linhas} de 200 linhas`}>
              <span style={{ transform: `scaleX(${Math.min(1, analise.linhas / 200)})` }} data-passou={analise.linhas > 200 || undefined} />
            </div>
            <ul className="criterios">
              {analise.criterios.map((c) => (
                <li key={c.id} data-ok={c.ok || undefined}>
                  <strong>{c.nome}</strong>
                  {!c.ok && <span>{c.dica}</span>}
                </li>
              ))}
            </ul>
          </>
        )}
        {analise.avisos.length > 0 && (
          <ul className="avisos-contexto">
            {analise.avisos.map((a) => (
              <li key={a}>{a}</li>
            ))}
          </ul>
        )}
        <h4>Blocos prontos</h4>
        <div className="blocos">
          {blocosSugeridos(contexto.deteccao).map((b) => (
            <button
              key={b.nome}
              type="button"
              className="chip chip-botao"
              title="Acrescenta no fim do arquivo"
              onClick={() => escrever(`${texto.trimEnd()}${texto.trim() ? '\n\n' : ''}${b.texto}`)}
            >
              + {b.nome}
            </button>
          ))}
        </div>
        {contexto.deteccao.stack.length > 0 && (
          <p className="contexto-nota">Detectado no projeto: {contexto.deteccao.stack.join(', ')}.</p>
        )}
        <p className="contexto-nota">
          É contexto, não trava: para bloquear uma ação de verdade, use permissões e hooks do Claude Code.
        </p>
      </aside>
    </div>
  )
}

/* ───────────── Agentes ───────────── */

const AGENTE_VAZIO: Agente = {
  nome: '',
  descricao: '',
  ferramentas: ['Read', 'Grep', 'Glob'],
  modelo: 'inherit',
  instrucoes: ''
}

const MODELOS: { id: Agente['modelo']; nome: string }[] = [
  { id: 'inherit', nome: 'O mesmo da sessão' },
  { id: 'haiku', nome: 'Haiku (rápido)' },
  { id: 'sonnet', nome: 'Sonnet' },
  { id: 'opus', nome: 'Opus' }
]

function ConstrutorAgentes({ contexto, onRevisar }: EditorProps): React.JSX.Element {
  const [selecionado, setSelecionado] = useState<string | null>(contexto.agentes[0]?.caminho ?? null)
  const original = contexto.agentes.find((a) => a.caminho === selecionado)
  const [agente, setAgente] = useState<Agente>(() => (original && markdownEmAgente(original.conteudo)) || AGENTE_VAZIO)
  // Agente pronto escolhido: vale na próxima troca de seleção, em vez do formulário vazio.
  const pronto = useRef<Agente | null>(null)

  useEffect(() => {
    const arquivo = contexto.agentes.find((a) => a.caminho === selecionado)
    setAgente((arquivo && markdownEmAgente(arquivo.conteudo)) || pronto.current || AGENTE_VAZIO)
    pronto.current = null
  }, [selecionado, contexto.agentes])

  const usarPronto = (modelo: Agente): void => {
    if (selecionado === null) setAgente(modelo)
    else {
      pronto.current = modelo
      setSelecionado(null)
    }
  }

  const nomeArquivo = nomeDeArquivo(agente.nome)
  const caminho = selecionado ?? `.claude/agents/${nomeArquivo}.md`

  // Depois de salvar um agente novo, ele passa a ser o selecionado.
  useEffect(() => {
    if (selecionado === null && contexto.agentes.some((a) => a.caminho === caminho)) setSelecionado(caminho)
  }, [contexto.agentes])
  const markdown = agenteEmMarkdown({ ...agente, nome: nomeArquivo })
  const valido = Boolean(nomeArquivo && agente.descricao.trim() && agente.instrucoes.trim())
  const escreveArquivos = agente.ferramentas.some((f) => f === 'Edit' || f === 'Write' || f === 'Bash')

  const mudar = (parcial: Partial<Agente>): void => setAgente((a) => ({ ...a, ...parcial }))

  return (
    <div className="contexto-grade contexto-grade-agentes">
      <nav className="contexto-arquivos" aria-label="Agentes do projeto">
        <h4>Agentes do projeto</h4>
        {contexto.agentes.map((a) => (
          <button
            key={a.caminho}
            type="button"
            className="contexto-arquivo"
            aria-current={a.caminho === selecionado || undefined}
            onClick={() => setSelecionado(a.caminho)}
          >
            <span>{a.caminho.replace('.claude/agents/', '').replace(/\.md$/, '')}</span>
          </button>
        ))}
        <button type="button" className="botao contexto-botao-regra" onClick={() => setSelecionado(null)}>
          <Icon nome="mais" tamanho={14} /> Novo agente
        </button>
        {AGENTES_PRONTOS.filter((p) => !contexto.agentes.some((a) => a.caminho === `.claude/agents/${p.agente.nome}.md`)).map((p) => (
          <button key={p.agente.nome} type="button" className="botao contexto-botao-regra" onClick={() => usarPronto(p.agente)}>
            <Icon nome="mais" tamanho={14} /> {p.rotulo} (pronto)
          </button>
        ))}
        <p className="contexto-nota">
          Cada agente vira um subagente do Claude Code em <code>.claude/agents</code>. Ele funciona também fora da Bigorna.
        </p>
      </nav>

      <form className="agente-form" onSubmit={(e) => e.preventDefault()}>
        <label>
          <span>Nome</span>
          <input
            value={agente.nome}
            placeholder="revisor-de-pr"
            disabled={selecionado !== null}
            onChange={(e) => mudar({ nome: e.target.value })}
          />
          <small>Vira o arquivo {nomeArquivo || '…'}.md</small>
        </label>
        <label>
          <span>Quando usar</span>
          <textarea
            rows={2}
            value={agente.descricao}
            placeholder="Revisa o diff antes do PR e explica o porquê de cada sugestão. Use depois de terminar uma feature."
            onChange={(e) => mudar({ descricao: e.target.value })}
          />
          <small>O Claude Code lê isto para decidir quando chamar o agente.</small>
        </label>
        <fieldset>
          <legend>Ferramentas permitidas</legend>
          <div className="ferramentas">
            {FERRAMENTAS_AGENTE.map((f) => (
              <label key={f.id} className="ferramenta">
                <input
                  type="checkbox"
                  checked={agente.ferramentas.includes(f.id)}
                  onChange={(e) =>
                    mudar({
                      ferramentas: e.target.checked ? [...agente.ferramentas, f.id] : agente.ferramentas.filter((x) => x !== f.id)
                    })
                  }
                />
                <span>{f.nome}</span>
                <code>{f.id}</code>
              </label>
            ))}
          </div>
          {escreveArquivos && <small className="alerta">Este agente pode mudar arquivos ou rodar comandos. O Claude Code ainda pede sua permissão no modo padrão.</small>}
          {agente.ferramentas.length === 0 && <small>Sem marcar nada, o agente herda todas as ferramentas da sessão.</small>}
        </fieldset>
        <label>
          <span>Modelo</span>
          <select value={agente.modelo} onChange={(e) => mudar({ modelo: e.target.value as Agente['modelo'] })}>
            {MODELOS.map((m) => (
              <option key={m.id} value={m.id}>
                {m.nome}
              </option>
            ))}
          </select>
        </label>
        <label className="agente-instrucoes">
          <span>Instruções</span>
          <textarea
            rows={8}
            value={agente.instrucoes}
            placeholder={'Você é um revisor de código. Para cada problema:\n- explique o porquê e o conceito por trás;\n- sugira o que estudar.'}
            onChange={(e) => mudar({ instrucoes: e.target.value })}
          />
        </label>
      </form>

      <aside className="contexto-analise agente-previa">
        <h4>Prévia do arquivo</h4>
        <pre>{markdown}</pre>
        <button
          type="button"
          className="botao botao-brasa"
          disabled={!valido || markdown === original?.conteudo}
          onClick={() => onRevisar({ caminho, antes: original?.conteudo ?? '', depois: markdown })}
        >
          Revisar e salvar
        </button>
        {!valido && <p className="contexto-nota">Preencha nome, quando usar e instruções.</p>}
      </aside>
    </div>
  )
}

/* ───────────── revisão antes de gravar ───────────── */

interface RevisaoProps {
  pendente: Pendente
  onCancelar: () => void
  onConfirmar: () => void
}

function RevisaoDiff({ pendente, onCancelar, onConfirmar }: RevisaoProps): React.JSX.Element {
  const linhas = useMemo(() => resumirDiff(diffLinhas(pendente.antes, pendente.depois)), [pendente])
  const mais = linhas.filter((l) => l.tipo === 'mais').length
  const menos = linhas.filter((l) => l.tipo === 'menos').length

  useEffect(() => {
    const aoTeclar = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') {
        e.preventDefault()
        onCancelar()
      }
    }
    window.addEventListener('keydown', aoTeclar)
    return () => window.removeEventListener('keydown', aoTeclar)
  }, [onCancelar])

  // Portal: a animação de entrada da tela cria um bloco de contenção para position: fixed.
  return createPortal(
    <div className="paleta-fundo" data-sobrepoe onMouseDown={(e) => e.target === e.currentTarget && onCancelar()}>
      <div className="paleta-caixa revisao" role="dialog" aria-modal="true" aria-label={`Revisar ${pendente.caminho}`}>
        <header className="revisao-topo">
          <code>{pendente.caminho}</code>
          <span className="numero revisao-contagem">
            <span data-tipo="mais">+{mais}</span> <span data-tipo="menos">−{menos}</span>
          </span>
        </header>
        <pre className="revisao-diff">
          {linhas.map((l, i) =>
            l.tipo === 'pulo' ? (
              <span key={i} className="diff-pulo">
                {`⋯ ${l.quantas} ${l.quantas === 1 ? 'linha igual' : 'linhas iguais'}`}
              </span>
            ) : (
              <span key={i} className={`diff-${l.tipo}`}>
                {l.tipo === 'mais' ? '+ ' : l.tipo === 'menos' ? '- ' : '  '}
                {l.texto || ' '}
              </span>
            )
          )}
        </pre>
        <footer className="revisao-acoes">
          <span className="dica">Grava direto na pasta do projeto. O Git guarda o histórico.</span>
          <button type="button" className="botao" onClick={onCancelar}>
            Voltar
          </button>
          <button type="button" className="botao botao-brasa" autoFocus onClick={onConfirmar}>
            Salvar arquivo
          </button>
        </footer>
      </div>
    </div>,
    document.body
  )
}
