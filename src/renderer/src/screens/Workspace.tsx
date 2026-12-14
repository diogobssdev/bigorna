import { TopBar } from '../components/TopBar'

/** Placeholder do terminal. xterm.js + node-pty chegam na Fase 1. */
export function Workspace(): React.JSX.Element {
  return (
    <section className="tela">
      <TopBar
        titulo="Terminal"
        subtitulo="O Claude Code oficial roda aqui. O login é dele, e a Bigorna nunca toca nas suas credenciais."
      />
      <div className="terminal" aria-label="Terminal (em breve)">
        <div className="terminal-abas">
          <span className="terminal-aba" aria-current="true">
            <span className="brasa-ponto" data-estado="apagada" aria-hidden="true" />
            PowerShell
          </span>
          <span className="terminal-dica">em breve</span>
        </div>
        <pre className="terminal-corpo">
          <span className="t-apagado"># prévia da fonte, com ligaduras: =&gt; !== -&gt; &lt;= ===</span>
          {'\n'}
          <span className="t-prompt">PS C:\projetos\bigorna&gt;</span> claude
          <span className="cursor" aria-hidden="true" />
        </pre>
      </div>
    </section>
  )
}
