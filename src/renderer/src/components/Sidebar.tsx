import { Brasa } from './Brasa'
import { Icon, type NomeIcone } from './Icon'
import { Logo } from './Logo'

export type Tela = 'home' | 'sprint' | 'workspace'

const ITENS: { id: Tela; rotulo: string; icone: NomeIcone; atalho: string }[] = [
  { id: 'home', rotulo: 'Home', icone: 'home', atalho: '1' },
  { id: 'sprint', rotulo: 'Sprint', icone: 'sprint', atalho: '2' },
  { id: 'workspace', rotulo: 'Terminal', icone: 'terminal', atalho: '3' }
]

const EM_BREVE: { rotulo: string; icone: NomeIcone }[] = [
  { rotulo: 'Evolução', icone: 'evolucao' },
  { rotulo: 'Configurações', icone: 'config' }
]

interface SidebarProps {
  atual: Tela
  onNavegar: (tela: Tela) => void
  versao?: string
}

export function Sidebar({ atual, onNavegar, versao }: SidebarProps): React.JSX.Element {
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
        <Brasa estado="apagada" rotulo="Nenhuma sessão de IA" />
        <span className="versao">{versao ? `v${versao}` : ' '}</span>
      </div>
    </nav>
  )
}
