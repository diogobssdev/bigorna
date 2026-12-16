import { useEffect, useMemo, useState } from 'react'
import {
  FERRAMENTAS_PRE_LIBERADAS,
  type EventoComCard,
  type Projeto,
  type ServidorLocalInfo,
  type TipoEvento
} from '../../../shared/api'
import { Icon } from '../components/Icon'
import { TopBar } from '../components/TopBar'
import { quando, useProjetos } from '../dados'
import { markdownEmAgente, type Agente } from '../contexto'
import { MODOS, ferramentaDeRisco } from '../permissoes'

const FILTROS: { id: string; rotulo: string; tipos: TipoEvento[] | null }[] = [
  { id: 'tudo', rotulo: 'Tudo', tipos: null },
  { id: 'comandos', rotulo: 'Comandos', tipos: ['comando'] },
  { id: 'arquivos', rotulo: 'Arquivos', tipos: ['arquivo'] },
  { id: 'sessoes', rotulo: 'Sessões', tipos: ['sessao'] },
  { id: 'kanban', rotulo: 'Kanban', tipos: ['criado', 'editado', 'movido', 'comentario', 'progresso', 'subtarefa'] }
]

const ROTULO_TIPO: Record<TipoEvento, string> = {
  criado: 'card',
  editado: 'card',
  movido: 'card',
  comentario: 'comentário',
  progresso: 'progresso',
  subtarefa: 'subtarefa',
  comando: 'comando',
  arquivo: 'arquivo',
  sessao: 'sessão'
}

interface SegurancaProps {
  onVerCard: (cardId: string) => void
}

/** O que está ligado, o que cada agente pode fazer e o que a IA fez de fato. */
export function Seguranca({ onVerCard }: SegurancaProps): React.JSX.Element {
  const projetos = useProjetos()
  const [servidor, setServidor] = useState<ServidorLocalInfo | null>(null)
  const [registro, setRegistro] = useState<EventoComCard[] | null>(null)
  const [filtro, setFiltro] = useState('tudo')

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

  const tipos = FILTROS.find((f) => f.id === filtro)?.tipos ?? null
  const visiveis = useMemo(
    () => (registro ?? []).filter((e) => !tipos || tipos.includes(e.tipo)),
    [registro, tipos]
  )

  return (
    <section className="tela">
      <TopBar titulo="Segurança" subtitulo="O que está ligado, o que cada agente pode e o que a IA fez." />

      <article className="painel config-secao">
        <header className="painel-cabecalho">
          <h3>O que está ligado</h3>
          <Icon nome="escudo" tamanho={18} />
        </header>
        <ul className="config-garantias">
          <li data-ok={servidor?.ativo || undefined}>
            <strong>Servidor local (MCP e hooks)</strong>
            <span>
              {servidor?.ativo
                ? `Ouvindo só em ${servidor.endereco}, com token novo a cada início. Nada de fora da máquina alcança.`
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
              Só leitura: {FERRAMENTAS_PRE_LIBERADAS.join(', ')}. Mover, comentar e criar cards pedem a sua aprovação.
              Os hooks só observam: nunca aprovam nada por você.
            </span>
          </li>
          <li data-ok>
            <strong>Dados dos cards</strong>
            <span>Num banco SQLite na pasta de dados do app, só nesta máquina. Nada sai daqui.</span>
          </li>
          <li data-ok>
            <strong>Telemetria</strong>
            <span>Nenhuma. Nada é enviado sem você ligar.</span>
          </li>
        </ul>
      </article>

      <article className="painel config-secao">
        <header className="painel-cabecalho">
          <h3>Permissões por projeto e agente</h3>
        </header>
        {projetos.length === 0 ? (
          <p className="config-vazio">Nenhum projeto ainda. Adicione um pelo + nas abas de projeto do Terminal.</p>
        ) : (
          <ul className="seguranca-projetos">
            {projetos.map((p) => (
              <PermissoesDoProjeto key={p.id} projeto={p} />
            ))}
          </ul>
        )}
      </article>

      <article className="painel config-secao">
        <header className="painel-cabecalho">
          <h3>Registro recente</h3>
          <div className="seguranca-filtros" role="group" aria-label="Filtrar o registro">
            {FILTROS.map((f) => (
              <button
                key={f.id}
                type="button"
                className="chip chip-botao"
                aria-pressed={filtro === f.id}
                onClick={() => setFiltro(f.id)}
              >
                {f.rotulo}
              </button>
            ))}
          </div>
        </header>
        <p className="config-texto">
          O que a IA e a Bigorna fizeram em todos os cards, do mais recente ao mais antigo. O que você mesmo fez fica na
          linha do tempo de cada card.
        </p>
        {registro && visiveis.length === 0 ? (
          <p className="painel-vazio">Nada registrado ainda.</p>
        ) : (
          <ol className="registro">
            {visiveis.map((e) => (
              <li key={e.id} data-tipo={e.tipo}>
                <time dateTime={e.criadoEm} title={new Date(e.criadoEm).toLocaleString('pt-BR')}>
                  {quando(e.criadoEm)}
                </time>
                <span className="registro-tipo">{ROTULO_TIPO[e.tipo]}</span>
                {e.tipo === 'comando' || e.tipo === 'arquivo' ? <code>{e.texto}</code> : <span>{e.texto}</span>}
                <button type="button" className="kcard-id registro-card" onClick={() => onVerCard(e.cardId)} title={e.tituloCard}>
                  {e.cardId}
                </button>
              </li>
            ))}
          </ol>
        )}
      </article>
    </section>
  )
}

/** Modo do projeto e, para cada subagente, as ferramentas que ele recebe. */
function PermissoesDoProjeto({ projeto }: { projeto: Projeto }): React.JSX.Element {
  const [agentes, setAgentes] = useState<{ caminho: string; agente: Agente | null }[] | null>(null)

  useEffect(() => {
    let vivo = true
    window.bigorna.contexto
      .ler(projeto.id)
      .then((ctx) => {
        if (!vivo) return
        setAgentes(ctx.agentes.filter((a) => a.existe).map((a) => ({ caminho: a.caminho, agente: markdownEmAgente(a.conteudo) })))
      })
      .catch(() => vivo && setAgentes([]))
    return () => {
      vivo = false
    }
  }, [projeto.id])

  return (
    <li>
      <div className="seguranca-projeto-cabecalho">
        <strong>{projeto.nome}</strong>
        <span className="chip" data-atencao={projeto.modoPermissao === 'acceptEdits' || undefined}>
          {MODOS[projeto.modoPermissao].rotulo}
        </span>
        {projeto.worktree && <span className="chip">worktree por card</span>}
      </div>
      {agentes && agentes.length === 0 && <p className="dica">Nenhum subagente em .claude/agents.</p>}
      {agentes && agentes.length > 0 && (
        <ul className="seguranca-agentes">
          {agentes.map(({ caminho, agente }) => (
            <li key={caminho}>
              <span className="seguranca-agente-nome">{agente?.nome || caminho}</span>
              <span className="seguranca-ferramentas">
                {!agente ? (
                  <span className="dica">Não consegui ler o cabeçalho do arquivo.</span>
                ) : agente.ferramentas.length === 0 ? (
                  <span className="chip" data-atencao>
                    todas as ferramentas da sessão
                  </span>
                ) : (
                  agente.ferramentas.map((f) => (
                    <span key={f} className="chip" data-atencao={ferramentaDeRisco(f) || undefined}>
                      {f}
                    </span>
                  ))
                )}
              </span>
            </li>
          ))}
        </ul>
      )}
    </li>
  )
}
