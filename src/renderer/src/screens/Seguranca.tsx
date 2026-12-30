import { useCallback, useEffect, useMemo, useState } from 'react'
import { FERRAMENTAS_PRE_LIBERADAS, type EventoComCard, type ServidorLocalInfo } from '../../../shared/api'
import { CartaoEvals } from '../components/CartaoEvals'
import { Icon, type NomeIcone } from '../components/Icon'
import { Ilustracao } from '../components/Ilustracao'
import { ItemRegistro } from '../components/ItemRegistro'
import { PermissoesDoProjeto, type AgenteLido } from '../components/PermissoesDoProjeto'
import type { Tela } from '../components/Sidebar'
import { TopBar } from '../components/TopBar'
import { markdownEmAgente } from '../contexto'
import { useAutomacoes, useCards, useProjetos } from '../dados'
import { MODOS } from '../permissoes'
import { GRUPO_DO_TIPO, diaDe, riscoDoEvento, rotuloDoDia, type GrupoTipo } from '../seguranca'

const FILTROS: { id: GrupoTipo | 'tudo'; rotulo: string; icone: NomeIcone }[] = [
  { id: 'tudo', rotulo: 'Tudo', icone: 'escudo' },
  { id: 'comando', rotulo: 'Comandos', icone: 'terminal' },
  { id: 'arquivo', rotulo: 'Arquivos', icone: 'arquivo' },
  { id: 'kanban', rotulo: 'Kanban', icone: 'sprint' },
  { id: 'conversa', rotulo: 'Comentários', icone: 'mensagem' },
  { id: 'sessao', rotulo: 'Sessões', icone: 'play' }
]

/** Alertas já conferidos, por id de evento. Fica só nesta máquina. */
const CHAVE_VISTOS = 'bigorna.seguranca.vistos'
const MAX_VISTOS = 500

function lerVistos(): Set<number> {
  try {
    const lido: unknown = JSON.parse(localStorage.getItem(CHAVE_VISTOS) ?? '[]')
    return new Set(Array.isArray(lido) ? lido.filter((n): n is number => Number.isInteger(n)) : [])
  } catch {
    return new Set()
  }
}

interface Atencao {
  id: string
  nivel: 'alto' | 'medio'
  icone: NomeIcone
  titulo: string
  detalhe: string
  /** Comando ou caminho, mostrado em fonte de código antes do detalhe. */
  codigo?: string
  acao?: { rotulo: string; executar: () => void }
}

interface SegurancaProps {
  onVerCard: (cardId: string) => void
  onNavegar: (tela: Tela) => void
}

/** O que a IA fez, o que pede um olhar e o que cada projeto e agente pode fazer. */
export function Seguranca({ onVerCard, onNavegar }: SegurancaProps): React.JSX.Element {
  const projetos = useProjetos()
  const cards = useCards()
  const { disparos } = useAutomacoes()
  const [servidor, setServidor] = useState<ServidorLocalInfo | null>(null)
  const [registro, setRegistro] = useState<EventoComCard[] | null>(null)
  const [agentes, setAgentes] = useState<Record<string, AgenteLido[]>>({})
  const [vistos, setVistos] = useState<Set<number>>(lerVistos)
  const [grupo, setGrupo] = useState<GrupoTipo | 'tudo'>('tudo')
  const [autor, setAutor] = useState<'todos' | 'ia' | 'sistema'>('todos')
  const [projetoFiltro, setProjetoFiltro] = useState('todos')
  const [soAlertas, setSoAlertas] = useState(false)
  const [busca, setBusca] = useState('')

  useEffect(() => {
    window.bigorna
      .servidorLocal()
      .then(setServidor)
      .catch(() => setServidor({ ativo: false, endereco: null }))
  }, [])

  useEffect(() => {
    let vivo = true
    const carregar = (): void => {
      window.bigorna.kanban
        .registro()
        .then((lido) => vivo && setRegistro(lido))
        .catch(() => vivo && setRegistro([]))
    }
    carregar()
    const parar = window.bigorna.kanban.aoMudar(carregar)
    return () => {
      vivo = false
      parar()
    }
  }, [])

  // Subagentes de cada projeto: alimentam os alertas e o quadro de permissões.
  useEffect(() => {
    let vivo = true
    for (const p of projetos) {
      window.bigorna.contexto
        .ler(p.id)
        .then((ctx) => {
          if (!vivo) return
          const lidos = ctx.agentes.filter((a) => a.existe).map((a) => ({ caminho: a.caminho, agente: markdownEmAgente(a.conteudo) }))
          setAgentes((atual) => ({ ...atual, [p.id]: lidos }))
        })
        .catch(() => vivo && setAgentes((atual) => ({ ...atual, [p.id]: [] })))
    }
    return () => {
      vivo = false
    }
  }, [projetos])

  const marcarVisto = useCallback((id: number): void => {
    setVistos((atual) => {
      const novo = new Set(atual)
      novo.add(id)
      return novo
    })
  }, [])
  // Grava fora do updater: o StrictMode chama updaters duas vezes.
  useEffect(() => {
    localStorage.setItem(CHAVE_VISTOS, JSON.stringify([...vistos].slice(-MAX_VISTOS)))
  }, [vistos])

  const hoje = diaDe(new Date().toISOString())
  const projetoDoCard = useMemo(() => new Map((cards ?? []).map((c) => [c.id, c.projetoId])), [cards])
  const comRisco = useMemo(
    () =>
      [...(registro ?? [])]
        .sort((a, b) => b.criadoEm.localeCompare(a.criadoEm) || b.id - a.id)
        .map((e) => ({ evento: e, risco: riscoDoEvento(e) })),
    [registro]
  )

  const doDia = comRisco.filter(({ evento }) => diaDe(evento.criadoEm) === hoje)
  const daIa = doDia.filter(({ evento }) => evento.autor === 'ia')
  const conta = (g: GrupoTipo): number => daIa.filter(({ evento }) => GRUPO_DO_TIPO[evento.tipo] === g).length
  const porHora = Array.from({ length: 24 }, (_, h) => {
    const naHora = doDia.filter(({ evento }) => new Date(evento.criadoEm).getHours() === h)
    return { total: naHora.length, risco: naHora.some(({ risco }) => risco) }
  })
  const maiorHora = Math.max(1, ...porHora.map((h) => h.total))
  const horaAgora = new Date().getHours()
  // O registro guarda os últimos eventos; se até o mais antigo é de hoje, o dia passou do limite.
  const diaCortado = Boolean(registro?.length && diaDe(registro[registro.length - 1].criadoEm) === hoje && registro.length >= 300)

  const atencoes: Atencao[] = []
  const pendentes = disparos.filter((d) => d.estado === 'pendente')
  if (pendentes.length) {
    atencoes.push({
      id: 'disparos',
      nivel: 'alto',
      icone: 'raio',
      titulo: `${pendentes.length} ${pendentes.length === 1 ? 'automação espera' : 'automações esperam'} o seu sim`,
      detalhe: pendentes.map((d) => (d.cardId ? `${d.nomeAutomacao} em ${d.cardId}` : d.nomeAutomacao)).slice(0, 3).join(' · '),
      acao: { rotulo: 'Ver automações', executar: () => onNavegar('automacoes') }
    })
  }
  for (const { evento, risco } of comRisco) {
    if (!risco || vistos.has(evento.id)) continue
    atencoes.push({
      id: `evento-${evento.id}`,
      nivel: evento.tipo === 'comando' ? 'alto' : 'medio',
      icone: evento.tipo === 'comando' ? 'terminal' : 'arquivo',
      titulo: `${evento.autor === 'ia' ? 'A IA' : 'A Bigorna'} ${evento.tipo === 'comando' ? 'rodou um comando que' : 'mexeu num arquivo sensível:'} ${risco}`,
      codigo: evento.texto,
      detalhe: `${evento.cardId}, ${rotuloDoDia(diaDe(evento.criadoEm), hoje).toLowerCase()}`,
      acao: { rotulo: 'Ver card', executar: () => onVerCard(evento.cardId) }
    })
  }
  for (const p of projetos.filter((p) => p.modoPermissao === 'acceptEdits')) {
    atencoes.push({
      id: `modo-${p.id}`,
      nivel: 'medio',
      icone: 'pasta',
      titulo: `${p.nome} edita arquivos sem perguntar`,
      detalhe: MODOS.acceptEdits.dica,
      acao: { rotulo: 'Ajustar', executar: () => onNavegar('config') }
    })
  }
  for (const p of projetos) {
    for (const { caminho, agente } of agentes[p.id] ?? []) {
      if (agente && agente.ferramentas.length === 0) {
        atencoes.push({
          id: `agente-${p.id}-${caminho}`,
          nivel: 'medio',
          icone: 'robo',
          titulo: `O agente ${agente.nome || caminho} recebe todas as ferramentas`,
          detalhe: `${p.nome}: sem a lista tools, ele herda tudo o que a sessão pode, inclusive Bash e edição.`,
          acao: { rotulo: 'Abrir Contexto', executar: () => onNavegar('contexto') }
        })
      }
    }
  }
  if (servidor && !servidor.ativo) {
    atencoes.push({
      id: 'servidor',
      nivel: 'medio',
      icone: 'escudo',
      titulo: 'Servidor local desligado',
      detalhe: 'O Claude Code abre sem o Kanban e sem os hooks: a Bigorna não vê o que ele faz.'
    })
  }
  const altos = atencoes.filter((a) => a.nivel === 'alto').length

  const filtrados = comRisco.filter(({ evento, risco }) => {
    if (grupo !== 'tudo' && GRUPO_DO_TIPO[evento.tipo] !== grupo) return false
    if (autor !== 'todos' && evento.autor !== autor) return false
    if (projetoFiltro !== 'todos' && (projetoDoCard.get(evento.cardId) ?? 'sem') !== projetoFiltro) return false
    if (soAlertas && !risco) return false
    const termo = busca.trim().toLowerCase()
    if (termo && !`${evento.texto} ${evento.cardId} ${evento.tituloCard}`.toLowerCase().includes(termo)) return false
    return true
  })
  const porDia: { dia: string; itens: typeof filtrados }[] = []
  for (const item of filtrados) {
    const dia = diaDe(item.evento.criadoEm)
    const ultimo = porDia[porDia.length - 1]
    if (ultimo?.dia === dia) ultimo.itens.push(item)
    else porDia.push({ dia, itens: [item] })
  }

  return (
    <section className="tela">
      <TopBar titulo="Segurança" subtitulo="O que a IA fez, o que pede um olhar e o que cada agente pode fazer." />

      <div className="hero seguranca-hero">
        <div className="hero-brilho" aria-hidden="true" />
        <div className="seguranca-hoje">
          <p className="hero-sobre">Hoje na oficina</p>
          <h2 className="hero-titulo">
            {daIa.length === 0 ? 'A IA não agiu hoje' : `${daIa.length}${diaCortado ? '+' : ''} ${daIa.length === 1 ? 'ação da IA' : 'ações da IA'}`}
          </h2>
          <ul className="seguranca-contas">
            <li>
              <Icon nome="terminal" tamanho={14} />
              <span className="numero">{conta('comando')}</span> comandos
            </li>
            <li>
              <Icon nome="arquivo" tamanho={14} />
              <span className="numero">{conta('arquivo')}</span> arquivos
            </li>
            <li>
              <Icon nome="sprint" tamanho={14} />
              <span className="numero">{conta('kanban')}</span> no Kanban
            </li>
            <li>
              <Icon nome="mensagem" tamanho={14} />
              <span className="numero">{conta('conversa')}</span> comentários
            </li>
          </ul>
          <p className="seguranca-estado" data-estado={atencoes.length === 0 ? 'ok' : altos ? 'alto' : 'medio'}>
            <Icon nome={atencoes.length === 0 ? 'check' : 'alerta'} tamanho={14} />
            {atencoes.length === 0
              ? 'Tudo tranquilo: nada pede o seu olhar.'
              : `${atencoes.length} ${atencoes.length === 1 ? 'ponto pede' : 'pontos pedem'} a sua atenção`}
          </p>
        </div>
        <div className="seguranca-horas" aria-label="Ações da IA e da Bigorna em cada hora de hoje">
          <div className="seguranca-horas-barras">
            {porHora.map((h, i) => (
              <span
                key={i}
                className="seguranca-hora"
                data-risco={h.risco || undefined}
                data-agora={i === horaAgora || undefined}
                data-futuro={i > horaAgora || undefined}
                title={`${String(i).padStart(2, '0')}h: ${h.total} ${h.total === 1 ? 'ação' : 'ações'}`}
              >
                <span style={{ transform: `scaleY(${h.total / maiorHora})` }} />
              </span>
            ))}
          </div>
          <div className="seguranca-horas-eixo" aria-hidden="true">
            <span>0h</span>
            <span>6h</span>
            <span>12h</span>
            <span>18h</span>
            <span>23h</span>
          </div>
        </div>
      </div>

      {atencoes.length > 0 && (
        <section className="atencao" aria-labelledby="atencao-titulo">
          <h3 id="atencao-titulo" className="secao-titulo">
            Precisa da sua atenção <span className="contador">{atencoes.length}</span>
          </h3>
          <ul className="atencao-lista">
            {atencoes.slice(0, 8).map((a) => (
              <li key={a.id} className="atencao-item" data-nivel={a.nivel}>
                <span className="atencao-icone" aria-hidden="true">
                  <Icon nome={a.icone} tamanho={16} />
                </span>
                <div className="atencao-texto">
                  <strong>{a.titulo}</strong>
                  <span>
                    {a.codigo && <code>{a.codigo}</code>}
                    {a.codigo ? ` · ${a.detalhe}` : a.detalhe}
                  </span>
                </div>
                {a.acao && (
                  <button type="button" className="botao" onClick={a.acao.executar}>
                    {a.acao.rotulo}
                  </button>
                )}
              </li>
            ))}
          </ul>
          {atencoes.length > 8 && <p className="dica">E mais {atencoes.length - 8}. Use o filtro Só alertas na linha do tempo.</p>}
        </section>
      )}

      <CartaoEvals />

      <article className="painel seguranca-linha">
        <header className="painel-cabecalho">
          <h3>Linha do tempo</h3>
          <span className="dica">O que a IA e a Bigorna fizeram em todos os cards. O que você fez fica no card.</span>
        </header>
        <div className="seguranca-filtros">
          <div className="segmentado" role="group" aria-label="Tipo de ação">
            {FILTROS.map((f) => (
              <button key={f.id} type="button" aria-pressed={grupo === f.id} onClick={() => setGrupo(f.id)}>
                <Icon nome={f.icone} tamanho={12} /> {f.rotulo}
              </button>
            ))}
          </div>
          <select value={autor} onChange={(e) => setAutor(e.target.value as typeof autor)} aria-label="Quem fez">
            <option value="todos">IA e Bigorna</option>
            <option value="ia">Só a IA</option>
            <option value="sistema">Só a Bigorna</option>
          </select>
          {projetos.length > 0 && (
            <select value={projetoFiltro} onChange={(e) => setProjetoFiltro(e.target.value)} aria-label="Projeto">
              <option value="todos">Todos os projetos</option>
              {projetos.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nome}
                </option>
              ))}
              <option value="sem">Cards sem projeto</option>
            </select>
          )}
          <button type="button" className="chip chip-botao seguranca-so-alertas" aria-pressed={soAlertas} onClick={() => setSoAlertas((s) => !s)}>
            <Icon nome="alerta" tamanho={12} /> Só alertas
          </button>
          <input
            className="campo seguranca-busca"
            type="search"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Buscar comando, arquivo ou card"
            aria-label="Buscar na linha do tempo"
          />
        </div>

        {registro === null ? (
          <p className="painel-vazio">Lendo o registro…</p>
        ) : porDia.length === 0 ? (
          <div className="vazio-ilustrado">
            <Ilustracao nome="livro" />
            <p className="painel-vazio">
              {registro.length === 0 ? 'Nada registrado ainda. Quando a IA agir num card, aparece aqui.' : 'Nada com esses filtros.'}
            </p>
          </div>
        ) : (
          porDia.map(({ dia, itens }) => (
            <section key={dia} className="lt-dia">
              <h4 className="lt-dia-titulo">
                {rotuloDoDia(dia, hoje)} <span className="contador">{itens.length}</span>
              </h4>
              <ol className="lt-lista">
                {itens.map(({ evento, risco }) => (
                  <ItemRegistro
                    key={evento.id}
                    evento={evento}
                    risco={risco}
                    visto={vistos.has(evento.id)}
                    onVerCard={onVerCard}
                    onMarcarVisto={marcarVisto}
                  />
                ))}
              </ol>
            </section>
          ))
        )}
      </article>

      <div className="home-colunas seguranca-rodape">
        <article className="painel">
          <header className="painel-cabecalho">
            <h3>O que está ligado</h3>
            <Icon nome="escudo" tamanho={18} />
          </header>
          <ul className="config-garantias">
            <li data-ok={servidor?.ativo || undefined}>
              <strong>Servidor local (MCP e hooks)</strong>
              <span>
                {servidor?.ativo
                  ? `Ouvindo só em ${servidor.endereco}, com token novo a cada início.`
                  : 'Desligado: o Claude Code abre sem o Kanban.'}
              </span>
            </li>
            <li data-ok>
              <strong>Login do Claude</strong>
              <span>É do próprio Claude Code (/login). A Bigorna nunca lê, guarda ou repassa essas credenciais.</span>
            </li>
            <li data-ok>
              <strong>Ferramentas da Bigorna sem pergunta</strong>
              <span>
                Só leitura: {FERRAMENTAS_PRE_LIBERADAS.join(', ')}. As outras seguem o modo do projeto: no Automático, quem decide é o
                classificador do Claude Code; nos demais, você aprova. Os hooks só observam.
              </span>
            </li>
            <li data-ok>
              <strong>Dados e telemetria</strong>
              <span>Cards num SQLite só nesta máquina. Nenhuma telemetria.</span>
            </li>
          </ul>
        </article>

        <article className="painel">
          <header className="painel-cabecalho">
            <h3>Permissões por projeto</h3>
          </header>
          {projetos.length === 0 ? (
            <p className="config-vazio">Nenhum projeto ainda. Adicione um pelo + nas abas de projeto do Terminal.</p>
          ) : (
            <ul className="seguranca-projetos">
              {projetos.map((p) => (
                <PermissoesDoProjeto key={p.id} projeto={p} agentes={agentes[p.id] ?? null} />
              ))}
            </ul>
          )}
        </article>
      </div>
    </section>
  )
}
