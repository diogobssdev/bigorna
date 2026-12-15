import { useMemo, useState } from 'react'
import { NOME_MCP, type ContextoProjeto } from '../../../shared/api'
import {
  adicionarServidor,
  alternarServidor,
  estadoDoServidor,
  lerServidores,
  referencia,
  removerServidor,
  type EstadoMcp,
  type NovoServidor
} from '../mcps'
import { Icon } from './Icon'

interface GerenciadorMcpProps {
  contexto: ContextoProjeto
  /** Toda gravação passa pela prévia do diff antes de ir para o disco. */
  onRevisar: (pendente: { caminho: string; antes: string; depois: string }) => void
}

const ROTULO_ESTADO: Record<EstadoMcp, string> = {
  ligado: 'ligado',
  desligado: 'desligado',
  pergunta: 'pergunta ao abrir'
}

const VAZIO: NovoServidor = { nome: '', tipo: 'stdio', comando: '', args: '', url: '', env: '' }

/** Servidores MCP do projeto (.mcp.json) e, só para ver, os de usuário e locais. */
export function GerenciadorMcp({ contexto, onRevisar }: GerenciadorMcpProps): React.JSX.Element {
  const { mcp, configLocal, configCompartilhada, mcpsDeFora, aprovacoesLocais } = contexto
  const { servidores, invalido } = useMemo(() => lerServidores(mcp.conteudo), [mcp.conteudo])
  const [novo, setNovo] = useState<NovoServidor>(VAZIO)
  const [erro, setErro] = useState<string | null>(null)

  const estado = (nome: string): EstadoMcp =>
    estadoDoServidor(nome, [configLocal.conteudo, configCompartilhada.conteudo], aprovacoesLocais)

  const alternar = (nome: string, ligar: boolean): void => {
    const depois = alternarServidor(configLocal.conteudo, nome, ligar)
    if (depois === null) {
      setErro(`${configLocal.caminho} não é um JSON válido. Corrija o arquivo antes.`)
      return
    }
    setErro(null)
    onRevisar({ caminho: configLocal.caminho, antes: configLocal.conteudo, depois })
  }

  const remover = (nome: string): void => {
    const depois = removerServidor(mcp.conteudo, nome)
    if (depois !== null) onRevisar({ caminho: mcp.caminho, antes: mcp.conteudo, depois })
  }

  const nomeRepetido = servidores.some((s) => s.nome === novo.nome)
  const podeAdicionar =
    NOME_MCP.test(novo.nome) && !nomeRepetido && (novo.tipo === 'stdio' ? novo.comando.trim() !== '' : /^https?:\/\//.test(novo.url.trim()))
  const envSolto = novo.env.split('\n').some((l) => l.includes('=') && !referencia(l.slice(l.indexOf('=') + 1)))

  const adicionar = (): void => {
    const depois = adicionarServidor(mcp.conteudo, novo)
    if (depois === null) {
      setErro(`${mcp.caminho} não é um JSON válido. Corrija o arquivo antes.`)
      return
    }
    setErro(null)
    onRevisar({ caminho: mcp.caminho, antes: mcp.conteudo, depois })
    setNovo(VAZIO)
  }

  return (
    <div className="mcps">
      {erro && (
        <p className="aviso" role="alert">
          {erro}
        </p>
      )}

      <article className="painel">
        <header className="painel-cabecalho">
          <h3>Do projeto</h3>
          <code className="dica">.mcp.json</code>
        </header>
        <p className="config-texto">
          Vão para o Git e valem para o time. Ligar e desligar fica no seu {configLocal.caminho}, que não vai para o Git. O
          Kanban da Bigorna não aparece aqui: ele entra sozinho nas sessões que o app abre.
        </p>
        {invalido ? (
          <p className="aviso">O .mcp.json não é um JSON válido. Corrija na mão antes de usar este painel.</p>
        ) : servidores.length === 0 ? (
          <p className="painel-vazio">Nenhum servidor no .mcp.json deste projeto.</p>
        ) : (
          <ul className="mcps-lista">
            {servidores.map((s) => {
              const atual = estado(s.nome)
              return (
                <li key={s.nome}>
                  <div className="mcps-servidor">
                    <strong>{s.nome}</strong>
                    <span className="chip">{s.tipo}</span>
                    <span className="chip" data-estado={atual}>
                      {ROTULO_ESTADO[atual]}
                    </span>
                    <code>{s.alvo}</code>
                  </div>
                  {s.valoresSoltos.length > 0 && (
                    <p className="dica" data-atencao>
                      Valor escrito direto no arquivo em {s.valoresSoltos.join(', ')}. Se for segredo, troque por {'${VARIAVEL}'} e
                      deixe o valor no ambiente.
                    </p>
                  )}
                  <div className="mcps-acoes">
                    <button type="button" className="botao" onClick={() => alternar(s.nome, atual !== 'ligado')}>
                      {atual === 'ligado' ? 'Desligar' : 'Ligar'}
                    </button>
                    <button
                      type="button"
                      className="icone-botao"
                      onClick={() => remover(s.nome)}
                      aria-label={`Remover ${s.nome} do .mcp.json`}
                      title="Remover do .mcp.json"
                    >
                      <Icon nome="lixeira" tamanho={14} />
                    </button>
                  </div>
                </li>
              )
            })}
          </ul>
        )}

        <form
          className="agente-form mcps-novo"
          onSubmit={(e) => {
            e.preventDefault()
            if (podeAdicionar) adicionar()
          }}
        >
          <strong>Adicionar servidor</strong>
          <div className="mcps-campos">
            <label>
              <span>Nome</span>
              <input value={novo.nome} placeholder="github" onChange={(e) => setNovo({ ...novo, nome: e.target.value })} />
              {nomeRepetido && <small className="alerta">Já existe um servidor com esse nome.</small>}
            </label>
            <label>
              <span>Tipo</span>
              <select value={novo.tipo} onChange={(e) => setNovo({ ...novo, tipo: e.target.value as NovoServidor['tipo'] })}>
                <option value="stdio">Comando local (stdio)</option>
                <option value="http">Endereço HTTP</option>
              </select>
            </label>
          </div>
          {novo.tipo === 'stdio' ? (
            <div className="mcps-campos">
              <label>
                <span>Comando</span>
                <input value={novo.comando} placeholder="npx" onChange={(e) => setNovo({ ...novo, comando: e.target.value })} />
              </label>
              <label>
                <span>Argumentos</span>
                <input
                  value={novo.args}
                  placeholder="-y @modelcontextprotocol/server-github"
                  onChange={(e) => setNovo({ ...novo, args: e.target.value })}
                />
              </label>
            </div>
          ) : (
            <label>
              <span>URL</span>
              <input value={novo.url} placeholder="https://mcp.exemplo.com/mcp" onChange={(e) => setNovo({ ...novo, url: e.target.value })} />
            </label>
          )}
          <label>
            <span>{novo.tipo === 'stdio' ? 'Variáveis de ambiente' : 'Headers'}</span>
            <textarea
              rows={2}
              value={novo.env}
              placeholder={novo.tipo === 'stdio' ? 'GITHUB_TOKEN=${GITHUB_TOKEN}' : 'Authorization=Bearer ${API_TOKEN}'}
              onChange={(e) => setNovo({ ...novo, env: e.target.value })}
            />
            <small className={envSolto ? 'alerta' : undefined}>
              Uma por linha. Use {'${VARIAVEL}'} para segredos: o .mcp.json vai para o Git.
            </small>
          </label>
          <div className="mcps-acoes">
            <button type="submit" className="botao botao-brasa" disabled={!podeAdicionar}>
              <Icon nome="mais" tamanho={14} />
              Revisar e adicionar
            </button>
          </div>
        </form>
      </article>

      <article className="painel">
        <header className="painel-cabecalho">
          <h3>De fora do projeto</h3>
          <span className="dica">só leitura</span>
        </header>
        <p className="config-texto">
          Servidores de usuário (valem em todo projeto) e locais (só seus, neste projeto). Para mudar, use{' '}
          <code>claude mcp</code> no terminal. A Bigorna mostra só nome, tipo e endereço: variáveis e headers ficam de fora.
        </p>
        {mcpsDeFora.length === 0 ? (
          <p className="painel-vazio">Nenhum servidor de usuário ou local.</p>
        ) : (
          <ul className="mcps-lista">
            {mcpsDeFora.map((s) => (
              <li key={`${s.escopo}-${s.nome}`}>
                <div className="mcps-servidor">
                  <strong>{s.nome}</strong>
                  <span className="chip">{s.escopo === 'usuario' ? 'usuário' : 'local'}</span>
                  <span className="chip">{s.tipo}</span>
                  <code>{s.alvo}</code>
                </div>
              </li>
            ))}
          </ul>
        )}
      </article>
    </div>
  )
}
