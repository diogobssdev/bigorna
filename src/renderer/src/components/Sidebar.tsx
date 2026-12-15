import { ROTULO_IA, useSessoesIa } from '../dados'
import { Brasa } from './Brasa'
import { Icon, type NomeIcone } from './Icon'
import { Logo } from './Logo'

export type Tela = 'home' | 'sprint' | 'workspace' | 'diario' | 'contexto' | 'evolucao' | 'seguranca' | 'config'

/** Ordem da barra lateral e atalhos Ctrl+1..8; a paleta e o App leem daqui. */
export const ITENS: { id: Tela; rotulo: string; icone: NomeIcone; atalho: string }[] = [
  { id: 'home', rotulo: 'Home', icone: 'home', atalho: '1' },
  { id: 'sprint', rotulo: 'Sprint', icone: 'sprint', atalho: '2' },
  { id: 'workspace', rotulo: 'Terminal', icone: 'terminal', atalho: '3' },
  { id: 'diario', rotulo: 'Diário', icone: 'diario', atalho: '4' },
  { id: 'contexto', rotulo: 'Contexto da IA', icone: 'contexto', atalho: '5' },
  { id: 'evolucao', rotulo: 'Evolução', icone: 'evolucao', atalho: '6' },
  { id: 'seguranca', rotulo: 'Segurança', icone: 'escudo', atalho: '7' },
  { id: 'config', rotulo: 'Configurações', icone: 'config', atalho: '8' }
]

const EM_BREVE: { rotulo: string; icone: NomeIcone }[] = [
  { rotulo: 'Automações', icone: 'raio' }
]

interface SidebarProps {
  atual: Tela
  onNavegar: (tela: Tela) => void
  versao?: string
}

function resumoIa(estados: string[]): { estado: 'trabalhando' | 'esperando' | 'apagada'; rotulo: string } {
  if (estados.length === 0) return { estado: 'apagada', rotulo: 'Nenhuma sessão de IA' }
  const esperando = estados.filter((e) => e === 'esperando').length
  const trabalhando = estados.filter((e) => e === 'trabalhando').length
  if (esperando) return { estado: 'esperando', rotulo: esperando === 1 ? ROTULO_IA.esperando : `${esperando} esperando você` }
  if (trabalhando) return { estado: 'trabalhando', rotulo: trabalhando === 1 ? ROTULO_IA.trabalhando : `${trabalhando} IAs trabalhando` }
  return { estado: 'apagada', rotulo: estados.length === 1 ? ROTULO_IA.terminou : `${estados.length} sessões paradas` }
}

export function Sidebar({ atual, onNavegar, versao }: SidebarProps): React.JSX.Element {
  const sessoes = useSessoesIa()
  const ia = resumoIa(sessoes.map((s) => s.estado))
  return (
    <nav className="sidebar" aria-label="Navegação principal">
      <div className="marca">
        <Logo size={26} />
        <span>Bigorna</span>
      </div>

      <div className="nav-grupo">
        {ITENS.map((item) => (
          <button
            key={item.id}
            type="button"
            className="nav-item"
            aria-current={atual === item.id ? 'page' : undefined}
            onClick={() => onNavegar(item.id)}
            title={`${item.rotulo} (Ctrl+${item.atalho})`}
          >
            <Icon nome={item.icone} />
            <span className="nav-rotulo">{item.rotulo}</span>
            <kbd className="nav-atalho">^{item.atalho}</kbd>
          </button>
        ))}
      </div>

      <div className="nav-grupo">
        <span className="nav-titulo">Em breve</span>
        {EM_BREVE.map((item) => (
          <button key={item.rotulo} type="button" className="nav-item" disabled>
            <Icon nome={item.icone} />
            <span className="nav-rotulo">{item.rotulo}</span>
          </button>
        ))}
      </div>

      <div className="sidebar-rodape">
        <button type="button" className="sidebar-ia" onClick={() => onNavegar('workspace')} title="Ir para o terminal">
          <Brasa estado={ia.estado} rotulo={ia.rotulo} />
        </button>
        <span className="versao">{versao ? `v${versao}` : ' '}</span>
      </div>
    </nav>
  )
}
