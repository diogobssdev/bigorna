import { useEffect, useState } from 'react'
import type { ServidorLocalInfo } from '../../../shared/api'
import { Icon } from '../components/Icon'
import { TopBar } from '../components/TopBar'
import { mensagemDeErro, useProjetos } from '../dados'

/** Projetos e um retrato honesto do que a Bigorna liga na sua máquina. */
export function Configuracoes(): React.JSX.Element {
  const projetos = useProjetos()
  const [servidor, setServidor] = useState<ServidorLocalInfo | null>(null)
  const [erro, setErro] = useState<string | null>(null)

  useEffect(() => {
    window.bigorna
      .servidorLocal()
      .then(setServidor)
      .catch(() => setServidor({ ativo: false, endereco: null }))
  }, [])

  const tentar = (acao: Promise<unknown>): void => {
    setErro(null)
    acao.catch((e: unknown) => setErro(mensagemDeErro(e)))
  }

  return (
    <section className="tela">
      <TopBar titulo="Configurações" subtitulo="Projetos, segurança e privacidade." />

      {erro && (
        <p className="aviso" role="alert">
          {erro}
        </p>
      )}

      <article className="painel config-secao">
        <header className="painel-cabecalho">
          <h3>Projetos</h3>
          <button type="button" className="botao botao-brasa" onClick={() => tentar(window.bigorna.projetos.adicionar())}>
            <Icon nome="pasta" tamanho={14} />
            Adicionar pasta
          </button>
        </header>
        <p className="config-texto">
          Um projeto é a pasta de um repositório. O card ligado a um projeto abre o terminal e o Claude Code direto nela.
        </p>
        {projetos.length === 0 ? (
          <p className="config-vazio">Nenhum projeto ainda.</p>
        ) : (
          <ul className="config-lista">
            {projetos.map((p) => (
              <li key={p.id}>
                <Icon nome="pasta" tamanho={16} />
                <div>
                  <strong>{p.nome}</strong>
                  <code>{p.pasta}</code>
                </div>
                <button
                  type="button"
                  className="icone-botao"
                  onClick={() => tentar(window.bigorna.projetos.remover(p.id))}
                  aria-label={`Remover projeto ${p.nome}`}
                  title="Remover da Bigorna (a pasta não é apagada)"
                >
                  <Icon nome="fechar" tamanho={14} />
                </button>
              </li>
            ))}
          </ul>
        )}
      </article>

      <article className="painel config-secao">
        <header className="painel-cabecalho">
          <h3>Segurança e privacidade</h3>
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
            <strong>Permissões do Claude Code</strong>
            <span>
              O Claude Code abre no modo padrão, que pede antes de editar arquivos e rodar comandos. Os hooks da Bigorna
              só observam: nunca aprovam nada por você.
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
    </section>
  )
}
