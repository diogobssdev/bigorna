import { Brasa } from '../components/Brasa'
import { Logo } from '../components/Logo'
import { TopBar } from '../components/TopBar'

function saudacao(agora: Date): string {
  const hora = agora.getHours()
  if (hora < 5) return 'Boa madrugada'
  if (hora < 12) return 'Bom dia'
  if (hora < 18) return 'Boa tarde'
  return 'Boa noite'
}

const ROTEIRO = [
  { fase: 'Fase 1', titulo: 'Terminal com Claude Code', texto: 'O Claude Code oficial num PowerShell embutido, com o seu próprio login.' },
  { fase: 'Fase 1', titulo: 'Kanban que a IA enxerga', texto: 'Cards locais que o Claude Code lê e move por um servidor MCP só em localhost.' },
  { fase: 'Fase 6', titulo: 'Trilha de evolução', texto: 'Cada card forjado vira evidência do caminho de júnior para pleno.' }
]

export function Home(): React.JSX.Element {
  const agora = new Date()
  const data = agora.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })

  return (
    <section className="tela">
      <TopBar titulo={saudacao(agora)} subtitulo={data} />

      <div className="hero">
        <div className="hero-brilho" aria-hidden="true" />
        <Logo size={72} />
        <div>
          <p className="hero-sobre">Bem-vindo à oficina</p>
          <h2 className="hero-titulo">Bigorna</h2>
          <p className="hero-texto">Onde o dev trabalha e se forja, de júnior a pleno.</p>
        </div>
      </div>

      <div className="home-colunas">
        <article className="painel">
          <header className="painel-cabecalho">
            <h3>Foco de hoje</h3>
            <span className="contador">0 de 3</span>
          </header>
          <ol className="foco">
            {[1, 2, 3].map((n) => (
              <li key={n} className="foco-vazio">
                <span className="foco-numero">{n}</span>
                Escolha um card da sprint
              </li>
            ))}
          </ol>
        </article>

        <article className="painel">
          <header className="painel-cabecalho">
            <h3>Sessões de IA</h3>
          </header>
          <ul className="sessoes">
            <li>
              <Brasa estado="trabalhando" rotulo="Exemplo: trabalhando num card" />
            </li>
            <li>
              <Brasa estado="esperando" rotulo="Exemplo: esperando você" />
            </li>
            <li>
              <Brasa estado="apagada" rotulo="Exemplo: terminou" />
            </li>
          </ul>
        </article>
      </div>

      <h3 className="secao-titulo">O que vem por aí</h3>
      <div className="grade">
        {ROTEIRO.map((item) => (
          <article key={item.titulo} className="cartao">
            <span className="selo">{item.fase}</span>
            <h4>{item.titulo}</h4>
            <p>{item.texto}</p>
          </article>
        ))}
      </div>
    </section>
  )
}
