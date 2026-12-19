import { useEffect, useRef, useState } from 'react'
import { Terminal, type ITheme } from '@xterm/xterm'
import { FitAddon } from '@xterm/addon-fit'
import '@xterm/xterm/css/xterm.css'
import type { EstadoIa, UsoIa } from '../../../shared/api'
import { ROTULO_IA, mensagemDeErro, resumoUso } from '../dados'
import { Icon } from './Icon'
import { EVENTO_TEMA, familiaTerminal, lerPreferencias, usePreferencias } from '../preferencias'
import { ehAtalhoDePrompt, registrarTerminalVivo } from '../terminais'
import { BandejaImagens } from './BandejaImagens'
import type { ImagemNoTerminal } from '../../../shared/api'
import { adaptadorPara } from '../../../shared/clisImagem'
import { atalhoDoEvento } from '../../../shared/prompts'

type Estado = 'abrindo' | 'vivo' | 'encerrado' | 'erro'

interface PainelTerminalProps {
  /** Se este terminal está visível: ao aparecer, o foco vai para o shell. */
  ativo: boolean
  /** Card desta aba: o shell abre na pasta do projeto dele. */
  cardId?: string | null
  /** Projeto da aba sem card: o shell abre na pasta dele. */
  projetoId?: string | null
  /** Perfil de conta: o main põe o CLAUDE_CONFIG_DIR dele no shell. undefined = o último do card. */
  perfilId?: string | null
  /** Aba aberta por uma automação: o Claude Code começa com o pedido dela, montado no main. */
  disparoId?: number
  /** Roda o Claude Code assim que o shell estiver pronto. */
  iniciarClaude?: boolean
  /** Conversa do histórico: o shell abre onde ela rodou e o Claude Code a retoma. */
  retomarId?: string
  /** Avisa qual sessão do main ficou ligada a esta aba (para mostrar o status da IA). */
  onSessao?: (terminalId: number | null) => void
  /** Status da IA nesta aba, vindo dos hooks do Claude Code. */
  estadoIa?: EstadoIa | null
  /** Contexto e custo estimado da sessão, vindos da status line. */
  uso?: UsoIa | null
  /** Abre o painel de revisão desta aba (o "terminei" de qualquer CLI). */
  onRevisar?: (terminalId: number) => void
}

const ATALHOS_DO_APP = new Set(['1', '2', '3', '4', '5', '6', '7', '8', '9', 'k', 'K', 'Tab'])

/** Quebra de linha no pedido do Claude Code: ESC + Enter, o mesmo que o /terminal-setup configura no VS Code. */
const NOVA_LINHA_CLAUDE = '\x1b\r'

/** Caminho como o Windows Terminal cola: entre aspas só quando tem espaço. */
function citarCaminho(caminho: string): string {
  return /\s/.test(caminho) ? `"${caminho}"` : caminho
}

function temArquivos(evento: React.DragEvent): boolean {
  return Array.from(evento.dataTransfer.types).includes('Files')
}

function token(nome: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(nome).trim()
}

/** O xterm.js não entende var(--...): a paleta sai dos tokens na hora de abrir. */
function temaDosTokens(): ITheme {
  return {
    background: token('--cor-terminal'),
    foreground: token('--cor-texto'),
    cursor: token('--cor-brasa'),
    cursorAccent: token('--cor-terminal'),
    selectionBackground: token('--terminal-selecao'),
    black: token('--ansi-preto'),
    red: token('--ansi-vermelho'),
    green: token('--ansi-verde'),
    yellow: token('--ansi-amarelo'),
    blue: token('--ansi-azul'),
    magenta: token('--ansi-magenta'),
    cyan: token('--ansi-ciano'),
    white: token('--ansi-branco'),
    brightBlack: token('--ansi-preto-claro'),
    brightRed: token('--ansi-vermelho-claro'),
    brightGreen: token('--ansi-verde-claro'),
    brightYellow: token('--ansi-amarelo-claro'),
    brightBlue: token('--ansi-azul-claro'),
    brightMagenta: token('--ansi-magenta-claro'),
    brightCyan: token('--ansi-ciano-claro'),
    brightWhite: token('--ansi-branco-claro')
  }
}

/** Terminal de verdade: xterm.js aqui, shell (node-pty) no processo principal. */
export function PainelTerminal({
  ativo,
  cardId = null,
  perfilId,
  projetoId = null,
  disparoId,
  iniciarClaude = false,
  retomarId,
  onSessao,
  estadoIa = null,
  uso = null,
  onRevisar
}: PainelTerminalProps): React.JSX.Element {
  const areaRef = useRef<HTMLDivElement>(null)
  const termRef = useRef<Terminal | null>(null)
  const ajustarRef = useRef<() => void>(() => undefined)
  const { fonteTerminal, tamanhoTerminal, ligaduras } = usePreferencias()
  const idRef = useRef<number | undefined>(undefined)
  const [estado, setEstado] = useState<Estado>('abrindo')
  const [shell, setShell] = useState('Terminal')
  const [codigoSaida, setCodigoSaida] = useState<number>()
  const [pasta, setPasta] = useState('')
  const [soltando, setSoltando] = useState(false)
  // Prints esperando para entrar no pedido (Ctrl+V com imagem ou imagem solta).
  const [imagens, setImagens] = useState<ImagemNoTerminal[]>([])
  const [recadoImagem, setRecadoImagem] = useState<string | null>(null)
  const imagensRef = useRef(imagens)
  imagensRef.current = imagens
  const acoesImagem = useRef({ inserir: () => undefined as void, descartarTudo: () => undefined as void })
  // Lido no atalho de teclado, que é registrado uma vez por shell.
  const claudeAberto = useRef(false)
  claudeAberto.current = estadoIa !== null
  // Só a primeira abertura da aba roda o Claude sozinho; reabrir o shell, não.
  const claudePendente = useRef(iniciarClaude)
  const avisarSessao = useRef(onSessao)
  avisarSessao.current = onSessao
  // Incrementar reabre o shell do zero.
  const [geracao, setGeracao] = useState(0)

  useEffect(() => {
    const area = areaRef.current
    if (!area) return
    const api = window.bigorna.terminal
    let cancelado = false
    const desfazer: (() => void)[] = []

    // Lido aqui, não do hook: mudar a fonte não pode reabrir o shell (o efeito abaixo ajusta ao vivo).
    const preferencias = lerPreferencias()
    const tamanhoFonte = preferencias.tamanhoTerminal
    const familia = familiaTerminal(preferencias.fonteTerminal, token('--fonte-mono'))
    const term = new Terminal({
      fontFamily: familia,
      fontSize: tamanhoFonte,
      lineHeight: 1.2,
      cursorStyle: 'block',
      // Nada pisca em loop: só a brasa da IA respira.
      cursorBlink: false,
      scrollback: 5000,
      theme: temaDosTokens()
    })
    const ajuste = new FitAddon()
    term.loadAddon(ajuste)
    termRef.current = term

    // Os hooks só existem quando a Bigorna abre o Claude; digitado à mão no
    // shell, ele chega sem eles. O Claude Code liga o modo 2031 (avisos de tema)
    // ao abrir e desliga ao sair, e o PowerShell nunca usa esse modo: é o sinal
    // de que ele está na tela, venha de onde vier.
    let claudeNaTela = false
    // false: o xterm segue tratando os outros modos da mesma sequência.
    term.parser.registerCsiHandler({ prefix: '?', final: 'h' }, (params) => {
      if (params.includes(2031)) claudeNaTela = true
      return false
    })
    term.parser.registerCsiHandler({ prefix: '?', final: 'l' }, (params) => {
      if (params.includes(2031)) claudeNaTela = false
      return false
    })

    // Ctrl+C com seleção copia (como no Windows Terminal); sem seleção, interrompe.
    // Ctrl+1..9 ficam com o app, para trocar de tela.
    term.attachCustomKeyEventHandler((evento) => {
      // Ctrl+V: o xterm mandaria ^V e quem cola é o programa da aba (o PSReadLine cola
      // várias linhas sem executar). Com imagem na área de transferência, vira print;
      // sem imagem, o ^V segue igual a antes.
      if (evento.ctrlKey && !evento.shiftKey && !evento.altKey && !evento.metaKey && evento.code === 'KeyV') {
        if (evento.type === 'keydown') {
          evento.preventDefault()
          const id = idRef.current
          if (id !== undefined) {
            window.bigorna.imagens
              .colar(id)
              .then((imagem) => {
                if (!imagem) return api.escrever(id, '\x16')
                setRecadoImagem(null)
                setImagens((atuais) => [...atuais, imagem])
              })
              .catch((e: unknown) => setRecadoImagem(mensagemDeErro(e)))
          }
        }
        return false
      }
      // Com prints na bandeja, Enter põe no pedido e Esc descarta (o resto segue para o shell).
      if (imagensRef.current.length > 0 && !evento.ctrlKey && !evento.altKey && !evento.shiftKey && !evento.metaKey) {
        if (evento.key === 'Enter' || evento.key === 'Escape') {
          if (evento.type === 'keydown') {
            evento.preventDefault()
            if (evento.key === 'Enter') acoesImagem.current.inserir()
            else acoesImagem.current.descartarTudo()
          }
          return false
        }
      }
      // Shift+Enter com o Claude Code aberto quebra a linha em vez de enviar.
      // No shell puro segue como Enter: o ESC apagaria a linha do PowerShell.
      const shiftEnter = evento.key === 'Enter' && evento.shiftKey && !evento.ctrlKey && !evento.altKey && !evento.metaKey
      if (shiftEnter && (claudeAberto.current || claudeNaTela)) {
        if (evento.type === 'keydown') {
          // Sem isso o keypress que vem depois mandaria o Enter mesmo assim.
          evento.preventDefault()
          if (idRef.current !== undefined) api.escrever(idRef.current, NOVA_LINHA_CLAUDE)
        }
        return false
      }
      // Ctrl+Alt+←/→ trocam de projeto: ficam com o app, não com o shell.
      if (evento.ctrlKey && evento.altKey && (evento.key === 'ArrowLeft' || evento.key === 'ArrowRight')) return false
      // Biblioteca de prompts (Ctrl+Shift+Espaço) e os atalhos dos prompts salvos ficam com o app.
      if (evento.ctrlKey && evento.shiftKey && !evento.altKey && evento.code === 'Space') return false
      if (ehAtalhoDePrompt(atalhoDoEvento(evento))) return false
      if (evento.type !== 'keydown' || !evento.ctrlKey || evento.altKey) return true
      if (!evento.shiftKey && ATALHOS_DO_APP.has(evento.key)) return false
      if (evento.shiftKey && evento.key.toLowerCase() === 'f') return false
      if (evento.key === 'c' && term.hasSelection()) {
        void navigator.clipboard.writeText(term.getSelection())
        term.clearSelection()
        return false
      }
      return true
    })

    const ajustar = (): void => {
      // Escondido (outra tela ativa) não tem tamanho: medir agora daria 0 colunas.
      if (area.offsetWidth > 0 && area.offsetHeight > 0) ajuste.fit()
    }
    ajustarRef.current = ajustar

    const iniciar = async (): Promise<void> => {
      // Medir antes da fonte carregar deixa as células com a largura errada.
      await document.fonts.load(`${tamanhoFonte}px ${familia}`).catch(() => [])
      if (cancelado) return
      term.open(area)
      ajustar()

      const tamanho = { cols: term.cols, rows: term.rows }
      const sessao = retomarId ? await api.retomar(tamanho, retomarId) : await api.abrir(tamanho, cardId ?? undefined, perfilId, projetoId ?? undefined)
      if (cancelado) {
        api.fechar(sessao.id)
        return
      }
      idRef.current = sessao.id
      setShell(sessao.shell)
      setPasta(sessao.pasta)
      setEstado('vivo')
      avisarSessao.current?.(sessao.id)

      desfazer.push(
        api.aoReceber((id, dados) => {
          if (id !== sessao.id) return
          term.write(dados)
          // Espera o shell desenhar o prompt antes de digitar: o PowerShell
          // descarta o que chega antes de terminar de carregar.
          if (claudePendente.current) {
            claudePendente.current = false
            window.setTimeout(() => {
              if (idRef.current === sessao.id) api.abrirClaude(sessao.id, disparoId)
            }, 400)
          }
        }),
        api.aoSair((id, codigo) => {
          if (id !== sessao.id) return
          idRef.current = undefined
          avisarSessao.current?.(null)
          setCodigoSaida(codigo)
          setEstado('encerrado')
        })
      )
      // Revisão e prompts colam por aqui: term.paste usa bracketed paste se a
      // CLI pediu, e o Enter vai separado, depois, para a colagem não ser enviada pela metade.
      desfazer.push(
        registrarTerminalVivo(sessao.id, {
          colar: (texto, enviar) => {
            term.paste(texto)
            if (enviar) window.setTimeout(() => idRef.current === sessao.id && api.escrever(sessao.id, '\r'), 150)
          },
          focar: () => term.focus(),
          aceitaColagem: () => term.modes.bracketedPasteMode
        })
      )
      const entrada = term.onData((dados) => api.escrever(sessao.id, dados))
      const redimensionamento = term.onResize((tamanho) => api.redimensionar(sessao.id, tamanho))
      desfazer.push(
        () => entrada.dispose(),
        () => redimensionamento.dispose()
      )
      term.focus()
    }

    let quadro = 0
    const observador = new ResizeObserver(() => {
      cancelAnimationFrame(quadro)
      quadro = requestAnimationFrame(ajustar)
    })
    observador.observe(area)

    iniciar().catch(() => {
      if (!cancelado) setEstado('erro')
    })

    return () => {
      cancelado = true
      observador.disconnect()
      cancelAnimationFrame(quadro)
      for (const fn of desfazer) fn()
      if (idRef.current !== undefined) api.fechar(idRef.current)
      idRef.current = undefined
      avisarSessao.current?.(null)
      termRef.current = null
      term.dispose()
    }
  }, [geracao, cardId, perfilId, retomarId, projetoId])

  useEffect(() => {
    if (ativo && estado === 'vivo') termRef.current?.focus()
  }, [ativo, estado])

  // Tema novo vale na hora: o xterm não lê var(--...), então a paleta é relida dos tokens.
  useEffect(() => {
    const trocar = (): void => {
      if (termRef.current) termRef.current.options.theme = temaDosTokens()
    }
    window.addEventListener(EVENTO_TEMA, trocar)
    return () => window.removeEventListener(EVENTO_TEMA, trocar)
  }, [])

  // Fonte nova vale na hora, sem reabrir o shell: o xterm remede as células e o fit recalcula colunas.
  useEffect(() => {
    let vivo = true
    const familia = familiaTerminal(fonteTerminal, token('--fonte-mono'))
    void document.fonts
      .load(`${tamanhoTerminal}px ${familia}`)
      .catch(() => [])
      .then(() => {
        const term = termRef.current
        if (!vivo || !term) return
        if (term.options.fontFamily === familia && term.options.fontSize === tamanhoTerminal) return
        term.options.fontFamily = familia
        term.options.fontSize = tamanhoTerminal
        ajustarRef.current()
      })
    return () => {
      vivo = false
    }
  }, [fonteTerminal, tamanhoTerminal])

  const abrirClaude = (): void => {
    if (idRef.current === undefined) return
    window.bigorna.terminal.abrirClaude(idRef.current)
    termRef.current?.focus()
  }

  // Arquivos soltos viram caminhos colados no prompt, como no Windows Terminal.
  // O Claude Code anexa imagens coladas assim.
  const aoArrastar = (evento: React.DragEvent): void => {
    if (estado !== 'vivo' || !temArquivos(evento)) return
    evento.preventDefault()
    evento.dataTransfer.dropEffect = 'copy'
    setSoltando(true)
  }

  const aoSoltar = (evento: React.DragEvent): void => {
    setSoltando(false)
    if (estado !== 'vivo' || !temArquivos(evento)) return
    evento.preventDefault()
    const todos = Array.from(evento.dataTransfer.files)
      .map((arquivo) => window.bigorna.terminal.caminhoDoArquivo(arquivo))
      .filter(Boolean)
    // Imagem vai para a bandeja (com miniatura e o jeito da CLI); outro arquivo cola o caminho.
    const ehImagem = (c: string): boolean => /\.(png|jpe?g|gif|webp|bmp)$/i.test(c)
    const id = idRef.current
    if (id !== undefined) {
      setRecadoImagem(null)
      for (const caminho of todos.filter(ehImagem)) {
        window.bigorna.imagens
          .soltar(id, caminho)
          .then((imagem) => setImagens((atuais) => (atuais.some((a) => a.caminho === imagem.caminho) ? atuais : [...atuais, imagem])))
          .catch((e: unknown) => setRecadoImagem(mensagemDeErro(e)))
      }
    }
    const caminhos = todos.filter((c) => !ehImagem(c))
    const term = termRef.current
    if (!term || caminhos.length === 0) return
    term.paste(`${caminhos.map(citarCaminho).join(' ')} `)
    term.focus()
  }

  const inserirImagens = (): void => {
    const term = termRef.current
    const lista = imagensRef.current
    if (!term || lista.length === 0) return
    const adaptador = adaptadorPara(lista.at(-1)?.cli ?? null)
    term.paste(`${lista.map((i) => adaptador.formato(i.caminho)).join(' ')} `)
    setImagens([])
    setRecadoImagem(null)
    term.focus()
  }

  const removerImagem = (caminho: string): void => {
    const id = idRef.current
    setImagens((atuais) => atuais.filter((i) => i.caminho !== caminho))
    if (id !== undefined) void window.bigorna.imagens.descartar(id, caminho).catch(() => undefined)
    termRef.current?.focus()
  }

  const descartarImagens = (): void => {
    for (const imagem of imagensRef.current) removerImagem(imagem.caminho)
    setRecadoImagem(null)
  }
  acoesImagem.current = { inserir: inserirImagens, descartarTudo: descartarImagens }

  const reabrir = (): void => {
    setEstado('abrindo')
    setCodigoSaida(undefined)
    setGeracao((g) => g + 1)
  }

  return (
    <div className="terminal terminal-vivo" data-sem-ligaduras={!ligaduras || undefined}>
      <div className="terminal-abas">
        <span className="terminal-aba" aria-current="true">
          {/* A brasa acende com os hooks do Claude Code: respira trabalhando, laranja esperando. */}
          <span
            className="brasa-ponto"
            data-estado={estadoIa === 'trabalhando' || estadoIa === 'esperando' ? estadoIa : 'apagada'}
            title={estadoIa ? ROTULO_IA[estadoIa] : 'Nenhum Claude Code com status aqui'}
            aria-hidden="true"
          />
          {shell}
        </span>
        {pasta && (
          <span className="terminal-pasta" title={pasta}>
            {pasta}
          </span>
        )}
        {resumoUso(uso) && (
          <span className="terminal-uso numero" title="Estimativa do próprio Claude Code: custo a preço de tabela">
            {resumoUso(uso)}
          </span>
        )}
        <div className="terminal-acoes">
          {estado === 'vivo' && onRevisar && (
            <button
              type="button"
              className="botao"
              onClick={() => idRef.current !== undefined && onRevisar(idRef.current)}
              title="Ver o que mudou desde o início da tarefa (o mesmo painel que abre quando a IA termina)"
            >
              <Icon nome="diff" tamanho={14} /> Revisar
            </button>
          )}
          {estado === 'vivo' && (
            <button type="button" className="botao botao-brasa" onClick={abrirClaude}>
              Abrir Claude Code
            </button>
          )}
          {(estado === 'encerrado' || estado === 'erro') && (
            <>
              <span className="terminal-dica" role="status">
                {estado === 'erro'
                  ? 'Não consegui abrir o shell'
                  : `Sessão encerrada (código ${codigoSaida ?? '?'})`}
              </span>
              <button type="button" className="botao" onClick={reabrir}>
                Reabrir
              </button>
            </>
          )}
          {estado === 'abrindo' && <span className="terminal-dica">acendendo…</span>}
        </div>
      </div>
      <BandejaImagens
        imagens={imagens}
        recado={recadoImagem}
        onInserir={inserirImagens}
        onRemover={removerImagem}
        onDescartarTudo={descartarImagens}
      />
      <div
        className="terminal-area"
        ref={areaRef}
        data-soltando={soltando || undefined}
        onDragOver={aoArrastar}
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setSoltando(false)
        }}
        onDrop={aoSoltar}
      />
    </div>
  )
}
