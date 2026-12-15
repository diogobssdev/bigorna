import { useEffect, useState } from 'react'
import { MODOS_PERMISSAO, type ModoPermissao, type ServidorLocalInfo } from '../../../shared/api'
import { Icon } from '../components/Icon'
import { TopBar } from '../components/TopBar'
import { mensagemDeErro, useProjetos } from '../dados'
import {
  FONTES_TERMINAL,
  LIMITES_PREFERENCIAS,
  salvarPreferencias,
  usePreferencias,
  type FonteTerminal,
  type Preferencias
} from '../preferencias'

const MODOS: Record<ModoPermissao, { rotulo: string; dica: string }> = {
  default: { rotulo: 'Pedir sempre', dica: 'Pede antes de editar arquivos e de rodar comandos. O mais seguro.' },
  plan: { rotulo: 'Planejar antes', dica: 'Só lê e propõe um plano; nada muda até você aprovar.' },
  acceptEdits: {
    rotulo: 'Aceitar edições',
    dica: 'Edita arquivos sem perguntar. Comandos ainda pedem. Revise o diff antes de commitar.'
  }
}

/** Projetos e um retrato honesto do que a Bigorna liga na sua máquina. */
export function Configuracoes(): React.JSX.Element {
  const projetos = useProjetos()
  const preferencias = usePreferencias()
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
                  <div className="config-projeto-opcoes">
                    <label>
                      <span>Claude Code nos cards</span>
                      <select
                        value={p.modoPermissao}
                        onChange={(e) =>
                          tentar(window.bigorna.projetos.configurar(p.id, { modoPermissao: e.target.value as ModoPermissao }))
                        }
                      >
                        {MODOS_PERMISSAO.map((modo) => (
                          <option key={modo} value={modo}>
                            {MODOS[modo].rotulo}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="config-marcar">
                      <input
                        type="checkbox"
                        checked={p.worktree}
                        onChange={(e) => tentar(window.bigorna.projetos.configurar(p.id, { worktree: e.target.checked }))}
                      />
                      <span>Um git worktree por card</span>
                    </label>
                  </div>
                  <p className="dica" data-atencao={p.modoPermissao === 'acceptEdits' || undefined}>
                    {MODOS[p.modoPermissao].dica}
                    {p.worktree && ` Cada card abre em ${p.nome}.worktrees, numa branch bigorna/<card>.`}
                  </p>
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
          <h3>Preferências</h3>
        </header>
        <div className="config-preferencias">
          <label className="config-marcar">
            <input
              type="checkbox"
              checked={preferencias.faiscas}
              onChange={(e) => salvarPreferencias({ faiscas: e.target.checked })}
            />
            <span>Faíscas ao forjar um card</span>
          </label>
          <label>
            <span>Fonte do terminal</span>
            <select
              value={preferencias.fonteTerminal}
              onChange={(e) => salvarPreferencias({ fonteTerminal: e.target.value as FonteTerminal })}
            >
              {FONTES_TERMINAL.map((fonte) => (
                <option key={fonte} value={fonte}>
                  {fonte}
                </option>
              ))}
            </select>
          </label>
          <label className="config-marcar">
            <input
              type="checkbox"
              checked={preferencias.ligaduras}
              onChange={(e) => salvarPreferencias({ ligaduras: e.target.checked })}
            />
            <span>Ligaduras</span>
            <code className="previa-ligaduras" data-sem-ligaduras={!preferencias.ligaduras || undefined} aria-hidden="true">
              {'=> != === -> <='}
            </code>
          </label>
          <CampoNumero
            rotulo="Tamanho (px)"
            campo="tamanhoTerminal"
            passo={0.5}
            valor={preferencias.tamanhoTerminal}
          />
          <CampoNumero rotulo="Foco (min)" campo="focoMin" passo={5} valor={preferencias.focoMin} />
          <CampoNumero rotulo="Pausa (min)" campo="pausaMin" passo={1} valor={preferencias.pausaMin} />
        </div>
        <p className="dica">
          Fonte que não estiver instalada cai na JetBrains Mono. As durações valem no próximo modo foco (Ctrl+Shift+F).
        </p>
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
              O Claude Code abre no modo que o projeto escolher acima; o padrão pede antes de editar arquivos e rodar
              comandos. Modos que pulam a pergunta de comando não são oferecidos. Os hooks da Bigorna só observam: nunca
              aprovam nada por você.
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

interface CampoNumeroProps {
  rotulo: string
  campo: keyof typeof LIMITES_PREFERENCIAS
  passo: number
  valor: number
}

/** Número com limites: o que passar do limite é trazido de volta ao sair do campo. */
function CampoNumero({ rotulo, campo, passo, valor }: CampoNumeroProps): React.JSX.Element {
  const [min, max] = LIMITES_PREFERENCIAS[campo]
  return (
    <label>
      <span>{rotulo}</span>
      <input
        key={valor}
        type="number"
        className="campo-numero numero"
        min={min}
        max={max}
        step={passo}
        defaultValue={valor}
        onBlur={(e) => {
          const lido = Number.parseFloat(e.target.value)
          if (Number.isFinite(lido)) salvarPreferencias({ [campo]: lido } as Partial<Preferencias>)
          else e.target.value = String(valor)
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur()
        }}
      />
    </label>
  )
}
