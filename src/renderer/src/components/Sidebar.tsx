import { ROTULO_IA, quando, useConta, useEvolucao, useLimites, useSessoesIa } from '../dados'
import { nivelDe } from '../evolucao'
import { Icon, type NomeIcone } from './Icon'
import { Logo } from './Logo'
import { EVENTO_PALETA } from './TopBar'
import { UsoDaIa } from './UsoDaIa'
import type { SessaoIa } from '../../../shared/api'

export type Tela = 'home' | 'sprint' | 'workspace' | 'diario' | 'contexto' | 'evolucao' | 'automacoes' | 'seguranca' | 'config'

/** Ordem da barra lateral e atalhos Ctrl+1..9; a paleta e o App leem daqui. */
export const ITENS: { id: Tela; rotulo: string; icone: NomeIcone; atalho: string }[] = [
  { id: 'home', rotulo: 'Home', icone: 'home', atalho: '1' },
  { id: 'sprint', rotulo: 'Sprint', icone: 'sprint', atalho: '2' },
  { id: 'workspace', rotulo: 'Terminal', icone: 'terminal', atalho: '3' },
  { id: 'diario', rotulo: 'Diário', icone: 'diario', atalho: '4' },
  { id: 'contexto', rotulo: 'Contexto da IA', icone: 'contexto', atalho: '5' },
  { id: 'evolucao', rotulo: 'Evolução', icone: 'evolucao', atalho: '6' },
  { id: 'automacoes', rotulo: 'Automações', icone: 'raio', atalho: '7' },
  { id: 'seguranca', rotulo: 'Segurança', icone: 'escudo', atalho: '8' },
  { id: 'config', rotulo: 'Configurações', icone: 'config', atalho: '9' }
]

interface SidebarProps {
  atual: Tela
  onNavegar: (tela: Tela) => void
  versao?: string
}

interface ResumoIa {
  estado: 'trabalhando' | 'esperando' | 'apagada'
  rotulo: string
  sessao: SessaoIa | null
}

/** A sessão que mais pede atenção vem primeiro: esperando, depois trabalhando. */
function resumoIa(sessoes: SessaoIa[]): ResumoIa {
  if (sessoes.length === 0) return { estado: 'apagada', rotulo: 'Nenhuma sessão de IA', sessao: null }
  const esperando = sessoes.filter((s) => s.estado === 'esperando')
  const trabalhando = sessoes.filter((s) => s.estado === 'trabalhando')
  if (esperando.length)
    return { estado: 'esperando', rotulo: esperando.length === 1 ? ROTULO_IA.esperando : `${esperando.length} esperando você`, sessao: esperando[0] }
  if (trabalhando.length)
    return { estado: 'trabalhando', rotulo: trabalhando.length === 1 ? ROTULO_IA.trabalhando : `${trabalhando.length} IAs trabalhando`, sessao: trabalhando[0] }
  return { estado: 'apagada', rotulo: sessoes.length === 1 ? ROTULO_IA.terminou : `${sessoes.length} sessões paradas`, sessao: sessoes[0] }
}

export function Sidebar({ atual, onNavegar, versao }: SidebarProps): React.JSX.Element {
  const sessoes = useSessoesIa()
  const evolucao = useEvolucao()
  const contas = useLimites()
  const nome = useConta()?.nome ?? null
  const ia = resumoIa(sessoes)
  const xp = evolucao?.xpTotal ?? 0
  const nivel = nivelDe(xp)
  return (
    <nav className="sidebar" aria-label="Navegação principal">
      <div className="marca mv-rise">
        <span className="mv-flutua">
          <Logo size={34} />
        </span>
        <div className="marca-texto">
          <span className="marca-nome">Bigorna</span>
          <span className="marca-sub">oficina do dev{versao ? ` · v${versao}` : ''}</span>
        </div>
      </div>

      <button
        type="button"
        className="sidebar-busca mv-rise mv-d1"
        onClick={() => window.dispatchEvent(new Event(EVENTO_PALETA))}
        title="Paleta de comandos (Ctrl+K)"
      >
        <Icon nome="busca" tamanho={16} />
        <span>Buscar</span>
        <kbd>Ctrl K</kbd>
      </button>

      <div className="nav-grupo">
        <span className="nav-titulo">Oficina</span>
        {ITENS.map((item, i) => (
          <button
            key={item.id}
            type="button"
            className={`nav-item mv-rise mv-d${Math.min(i + 1, 9)}`}
            aria-current={atual === item.id ? 'page' : undefined}
            onClick={() => onNavegar(item.id)}
            title={`${item.rotulo} (Ctrl+${item.atalho})`}
          >
            <Icon nome={item.icone} />
            <span className="nav-rotulo">{item.rotulo}</span>
            {atual === item.id && <span className="nav-ponto mv-ping" aria-hidden="true" />}
            <kbd className="nav-atalho">^{item.atalho}</kbd>
          </button>
        ))}
      </div>

      <div className="sidebar-rodape">
        <button
          type="button"
          className="sidebar-ia mv-rise mv-d8"
          data-estado={ia.estado}
          onClick={() => onNavegar('workspace')}
          title="Ir para o terminal"
        >
          {ia.estado === 'trabalhando' && <span className="mv-brilha-borda" aria-hidden="true" />}
          <span className="sidebar-ia-topo">
            <span className="brasa-ponto" data-estado={ia.estado} aria-hidden="true" />
            <span>{ia.rotulo}</span>
            {ia.sessao?.cardId && <span className="sidebar-ia-card">{ia.sessao.cardId}</span>}
          </span>
          <span className="sidebar-ia-detalhe">
            {ia.sessao ? `${ia.sessao.perfil} · ${quando(ia.sessao.desde)}` : 'Abra o Claude Code pelo terminal'}
          </span>
        </button>

        <UsoDaIa contas={contas} onAbrir={() => onNavegar('home')} />

        <button type="button" className="sidebar-pessoa mv-rise mv-d9 nav-item" onClick={() => onNavegar('evolucao')} title="Ver sua evolução">
          <span className="sidebar-avatar" aria-hidden="true">
            {(nome ?? nivel.nome).charAt(0).toUpperCase()}
          </span>
          <span className="sidebar-pessoa-texto">
            <span className="sidebar-pessoa-nome">{nome ?? nivel.nome}</span>
            <span className="marca-sub">{`${nome ? `${nivel.nome} · ` : ''}${xp} XP${nivel.proximo && !nome ? ` · faltam ${nivel.proximo.desde - xp}` : ''}`}</span>
          </span>
        </button>
      </div>
    </nav>
  )
}
