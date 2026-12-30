import { useCallback, useEffect, useRef, useState } from 'react'
import { AvisoAtualizacao } from './components/AvisoAtualizacao'
import { AvisosAutomacao } from './components/AvisosAutomacao'
import { OficinaViva } from './components/OficinaViva'
import { ModoFoco, iniciarFoco, type EstadoFoco } from './components/ModoFoco'
import { Paleta } from './components/Paleta'
import { ITENS, Sidebar, type Tela } from './components/Sidebar'
import { EVENTO_PALETA } from './components/TopBar'
import { Configuracoes } from './screens/Configuracoes'
import { Automacoes } from './screens/Automacoes'
import { Contexto } from './screens/Contexto'
import { Diario } from './screens/Diario'
import { Evolucao } from './screens/Evolucao'
import { Home } from './screens/Home'
import { Seguranca } from './screens/Seguranca'
import { Sprint } from './screens/Sprint'
import { Workspace, type Aba } from './screens/Workspace'
import type { ConversaAntiga } from '../../shared/api'
import { useAtualizacao, useProcurarAtualizacao } from './dados'
import { lerPreferencias, usePreferencias } from './preferencias'

const ATALHOS: Record<string, Tela> = Object.fromEntries(ITENS.map((item) => [item.atalho, item.id]))
/** O main recusa mais que isso por janela; aqui o limite fica visível antes. */
const MAX_ABAS = 8

export function App(): React.JSX.Element {
  const [tela, setTela] = useState<Tela>('home')
  const [versao, setVersao] = useState<string>()
  const [cardAberto, setCardAberto] = useState<string | null>(null)
  // Abas e aba ativa num estado só: mudam juntas, sem efeito colateral no meio.
  const [terminais, setTerminais] = useState<{ abas: Aba[]; ativa: number | null }>({
    abas: [{ chave: 1, cardId: null, iniciarClaude: false, perfilId: null }],
    ativa: 1
  })
  const { abas, ativa: abaAtiva } = terminais
  const [paletaAberta, setPaletaAberta] = useState(false)
  // Aba com que o Contexto da IA abre (o "Gerenciar prompts" do terminal leva direto à de prompts).
  const [abaContexto, setAbaContexto] = useState<'prompts' | null>(null)
  const [foco, setFoco] = useState<EstadoFoco | null>(null)
  const proximaChave = useRef(2)
  const { procurarAtualizacao, oficina3d } = usePreferencias()
  const atualizacao = useAtualizacao()
  // "Depois" vale até o app fechar: aí a versão já entra sozinha.
  const [atualizacaoAdiada, setAtualizacaoAdiada] = useState<string | null>(null)
  useProcurarAtualizacao(procurarAtualizacao)

  const setAbaAtiva = useCallback((chave: number) => setTerminais((t) => ({ ...t, ativa: chave })), [])

  useEffect(() => {
    window.bigorna
      ?.getAppInfo()
      .then((info) => setVersao(info.version))
      .catch(() => setVersao(undefined))
  }, [])

  const abrirAba = useCallback(
    (cardId: string | null, iniciarClaude: boolean, perfilId: string | null = null, projetoId: string | null = null): void => {
    // A chave sai antes do updater: o StrictMode chama updaters duas vezes.
    const nova = proximaChave.current++
    setTerminais((t) => {
      // Um card tem no máximo uma aba: voltar a ele reaproveita a sessão.
      const existente = cardId
        ? t.abas.find((a) => a.cardId === cardId && a.disparoId === undefined && a.retomarId === undefined)
        : undefined
      if (existente && existente.perfilId === perfilId) return { ...t, ativa: existente.chave }
      // Outro perfil de conta: a aba antiga fecha (e o shell dela) e uma sessão
      // nova começa lendo a passagem de contexto do card.
      const abas = existente ? t.abas.filter((a) => a.chave !== existente.chave) : t.abas
      if (abas.length >= MAX_ABAS) return t
      return { abas: [...abas, { chave: nova, cardId, iniciarClaude, perfilId, projetoId: cardId ? undefined : projetoId }], ativa: nova }
    })
    setTela('workspace')
    },
    []
  )

  // Conversa antiga: aba própria que roda claude --resume onde ela rodou.
  const retomarConversa = useCallback((conversa: ConversaAntiga): void => {
    const nova = proximaChave.current++
    setTerminais((t) => {
      const existente = t.abas.find((a) => a.retomarId === conversa.id)
      if (existente) return { ...t, ativa: existente.chave }
      if (t.abas.length >= MAX_ABAS) return t
      const aba: Aba = { chave: nova, cardId: conversa.cardId, iniciarClaude: true, perfilId: conversa.perfilId, retomarId: conversa.id }
      return { abas: [...t.abas, aba], ativa: nova }
    })
    setTela('workspace')
  }, [])

  const fecharAba = useCallback((chave: number): void => {
    setTerminais((t) => {
      const resto = t.abas.filter((a) => a.chave !== chave)
      return { abas: resto, ativa: t.ativa === chave ? (resto.at(-1)?.chave ?? null) : t.ativa }
    })
  }, [])

  // Bot aprovado: aba própria (do card ou do projeto) rodando o agente ou o
  // comando. O que roda vem do main; a aba só diz qual disparo ela é.
  useEffect(() => {
    return window.bigorna.automacoes.aoAbrirTerminal(({ cardId, projetoId, disparoId }) => {
      const nova = proximaChave.current++
      setTerminais((t) =>
        t.abas.length >= MAX_ABAS
          ? t
          : {
              abas: [...t.abas, { chave: nova, cardId, projetoId: cardId ? undefined : projetoId, iniciarClaude: true, perfilId: undefined, disparoId }],
              ativa: nova
            }
      )
      setTela('workspace')
    })
  }, [])

  const comecarNoTerminal = useCallback(
    (cardId: string, perfilId: string | null) => {
      setCardAberto(null)
      abrirAba(cardId, true, perfilId)
    },
    [abrirAba]
  )

  // Modo foco: some a navegação, fica o terminal e o relógio do pomodoro.
  const alternarFoco = useCallback((): void => {
    // Lido fora do updater: o StrictMode chama updaters duas vezes.
    const { focoMin, pausaMin } = lerPreferencias()
    setFoco((atual) => (atual ? null : iniciarFoco({ foco: focoMin, pausa: pausaMin })))
    setTela('workspace')
  }, [])

  const verCard = useCallback((cardId: string) => {
    setCardAberto(cardId)
    setTela('sprint')
  }, [])

  useEffect(() => {
    const abrir = (): void => setPaletaAberta(true)
    window.addEventListener(EVENTO_PALETA, abrir)
    return () => window.removeEventListener(EVENTO_PALETA, abrir)
  }, [])

  // Teclado primeiro: Ctrl+1..9 trocam de tela, Ctrl+K abre a paleta,
  // Ctrl+Tab passa pelas abas do terminal e Ctrl+Shift+F liga o modo foco.
  useEffect(() => {
    const aoTeclar = (evento: KeyboardEvent): void => {
      if (!evento.ctrlKey || evento.altKey) return
      const destino = ATALHOS[evento.key]
      if (!evento.shiftKey && destino) {
        evento.preventDefault()
        setTela(destino)
        return
      }
      if (evento.key.toLowerCase() === 'k' && !evento.shiftKey) {
        evento.preventDefault()
        setPaletaAberta((aberta) => !aberta)
        return
      }
      if (evento.key.toLowerCase() === 'f' && evento.shiftKey) {
        evento.preventDefault()
        alternarFoco()
        return
      }
      if (evento.key === 'Tab' && abas.length > 1) {
        evento.preventDefault()
        const posicao = abas.findIndex((a) => a.chave === abaAtiva)
        const passo = evento.shiftKey ? -1 : 1
        setAbaAtiva(abas[(posicao + passo + abas.length) % abas.length].chave)
        setTela('workspace')
      }
    }
    window.addEventListener('keydown', aoTeclar)
    return () => window.removeEventListener('keydown', aoTeclar)
  }, [abas, abaAtiva, alternarFoco])

  return (
    <div className="app" data-foco={foco ? '' : undefined} data-tela={tela}>
      {oficina3d && <OficinaViva tela={tela} semBarra={foco !== null} onAbrir={setTela} />}
      {!foco && <Sidebar atual={tela} onNavegar={setTela} versao={versao} />}
      {/* A key reinicia a animação de entrada a cada troca de tela. */}
      <main className="conteudo" key={tela} hidden={tela === 'workspace'}>
        {tela === 'home' && <Home onVerCard={verCard} onComecar={comecarNoTerminal} onNavegar={setTela} onFoco={alternarFoco} />}
        {tela === 'sprint' && (
          <Sprint selecionado={cardAberto} onSelecionar={setCardAberto} onComecar={comecarNoTerminal} />
        )}
        {tela === 'diario' && <Diario onVerCard={verCard} />}
        {tela === 'contexto' && <Contexto abaInicial={abaContexto} />}
        {tela === 'evolucao' && <Evolucao onVerCard={verCard} />}
        {tela === 'automacoes' && <Automacoes onVerCard={verCard} />}
        {tela === 'seguranca' && <Seguranca onVerCard={verCard} onNavegar={setTela} />}
        {tela === 'config' && <Configuracoes onIrParaTerminal={() => setTela('workspace')} />}
      </main>
      {/* Os terminais nunca desmontam: sair da tela não pode matar a sessão do Claude. */}
      <main className="conteudo conteudo-terminal" hidden={tela !== 'workspace'}>
        <Workspace
          ativo={tela === 'workspace' && !paletaAberta}
          abas={abas}
          abaAtiva={abaAtiva}
          onAtivar={setAbaAtiva}
          onFechar={fecharAba}
          onNova={(projetoId) => abrirAba(null, false, null, projetoId)}
          onRetomar={retomarConversa}
          onVerCard={verCard}
          modoFoco={foco !== null}
          onMostrarAba={(chave) => {
            setAbaAtiva(chave)
            setTela('workspace')
          }}
          onGerenciarPrompts={() => {
            setAbaContexto('prompts')
            setTela('contexto')
          }}
        />
      </main>
      <AvisosAutomacao
        onAbrirSprint={() => setTela('sprint')}
        topo={
          atualizacao.fase === 'pronta' && atualizacao.versao && atualizacao.versao !== atualizacaoAdiada ? (
            <AvisoAtualizacao versao={atualizacao.versao} onDepois={() => setAtualizacaoAdiada(atualizacao.versao ?? null)} />
          ) : null
        }
      />
      {foco && <ModoFoco estado={foco} onMudar={setFoco} onSair={() => setFoco(null)} />}
      {paletaAberta && (
        <Paleta
          onFechar={() => setPaletaAberta(false)}
          onNavegar={setTela}
          onVerCard={verCard}
          onComecar={comecarNoTerminal}
          onNovoTerminal={() => abrirAba(null, false)}
          focoAtivo={foco !== null}
          onAlternarFoco={alternarFoco}
        />
      )}
    </div>
  )
}
