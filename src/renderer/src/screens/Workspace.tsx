import { PainelTerminal } from '../components/PainelTerminal'
import { TopBar } from '../components/TopBar'

interface WorkspaceProps {
  ativo: boolean
}

/** Tela do terminal. Fica montada mesmo escondida, para o shell não morrer ao trocar de tela. */
export function Workspace({ ativo }: WorkspaceProps): React.JSX.Element {
  return (
    <section className="tela tela-terminal">
      <TopBar
        titulo="Terminal"
        subtitulo="O Claude Code oficial roda aqui. O login é dele, e a Bigorna nunca toca nas suas credenciais."
      />
      <PainelTerminal ativo={ativo} />
    </section>
  )
}
