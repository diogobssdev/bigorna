import { useState } from 'react'
import { LIMITE_NOME_PERFIL, MODOS_PERMISSAO, PERFIL_PADRAO, type ModoPermissao } from '../../../shared/api'
import { Icon } from '../components/Icon'
import { TopBar } from '../components/TopBar'
import { mensagemDeErro, usePerfis, useProjetos } from '../dados'
import {
  FONTES_TERMINAL,
  LIMITES_PREFERENCIAS,
  TEMAS,
  micaLigada,
  salvarPreferencias,
  usePreferencias,
  type FonteTerminal,
  type Preferencias,
  type Tema
} from '../preferencias'

const ROTULO_TEMA: Record<Tema, string> = { escuro: 'Escuro', claro: 'Claro', sistema: 'Seguir o Windows' }
import { MODOS } from '../permissoes'

interface ConfiguracoesProps {
  /** Projetos novos entram pelas abas do Terminal; daqui só se ajusta. */
  onIrParaTerminal: () => void
}

/** Projetos e preferências. O retrato do que está ligado mora na tela Segurança. */
export function Configuracoes({ onIrParaTerminal }: ConfiguracoesProps): React.JSX.Element {
  const projetos = useProjetos()
  const preferencias = usePreferencias()
  const perfis = usePerfis()
  const [nomePerfil, setNomePerfil] = useState('')
  const [erro, setErro] = useState<string | null>(null)

  const tentar = (acao: Promise<unknown>): void => {
    setErro(null)
    acao.catch((e: unknown) => setErro(mensagemDeErro(e)))
  }

  return (
    <section className="tela">
      <TopBar titulo="Configurações" subtitulo="Projetos e preferências." />

      {erro && (
        <p className="aviso" role="alert">
          {erro}
        </p>
      )}

      <article className="painel config-secao">
        <header className="painel-cabecalho">
          <h3>Projetos</h3>
        </header>
        <p className="config-texto">
          Um projeto é a pasta de um repositório. Para adicionar um, use o <strong>+</strong> nas abas de projeto do Terminal.
          Aqui você ajusta como cada um abre o Claude Code.
        </p>
        {projetos.length === 0 ? (
          <div className="config-vazio">
            <p>Nenhum projeto ainda.</p>
            <button type="button" className="botao botao-brasa" onClick={onIrParaTerminal}>
              <Icon nome="terminal" tamanho={14} />
              Adicionar pelo Terminal
            </button>
          </div>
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
          <h3>Perfis do Claude Code</h3>
        </header>
        <p className="config-texto">
          Uma conta por perfil (por exemplo, pessoal e da empresa), cada uma com a própria pasta de configuração. Você escolhe o
          perfil ao começar um card; trocar abre uma sessão nova que continua pela passagem de contexto.
        </p>
        <ul className="config-lista">
          <li>
            <Icon nome="escudo" tamanho={16} />
            <div>
              <strong>{PERFIL_PADRAO}</strong>
              <code>a configuração normal do seu Claude Code</code>
            </div>
          </li>
          {perfis.map((p) => (
            <li key={p.id}>
              <Icon nome="escudo" tamanho={16} />
              <div>
                <strong>{p.nome}</strong>
                <code>{p.pasta}</code>
              </div>
              <button
                type="button"
                className="icone-botao"
                onClick={() => tentar(window.bigorna.perfis.remover(p.id))}
                aria-label={`Remover perfil ${p.nome}`}
                title="Remover da Bigorna (a pasta e o login continuam no disco)"
              >
                <Icon nome="fechar" tamanho={14} />
              </button>
            </li>
          ))}
        </ul>
        <form
          className="config-perfis-novo"
          onSubmit={(e) => {
            e.preventDefault()
            if (nomePerfil.trim()) tentar(window.bigorna.perfis.criar(nomePerfil, false).then(() => setNomePerfil('')))
          }}
        >
          <input
            value={nomePerfil}
            maxLength={LIMITE_NOME_PERFIL}
            placeholder="Nome do perfil, como Trabalho"
            onChange={(e) => setNomePerfil(e.target.value)}
            aria-label="Nome do novo perfil"
          />
          <button type="submit" className="botao botao-brasa" disabled={!nomePerfil.trim()}>
            Criar com pasta nova
          </button>
          <button
            type="button"
            className="botao"
            disabled={!nomePerfil.trim()}
            onClick={() =>
              tentar(
                window.bigorna.perfis.criar(nomePerfil, true).then((criado) => {
                  if (criado) setNomePerfil('')
                })
              )
            }
          >
            Usar pasta existente
          </button>
        </form>
        <p className="dica">
          Na primeira sessão de um perfil novo, faça /login no Claude Code. O login fica na pasta do perfil: a Bigorna nunca
          lê, copia nem apaga o que há nela.
        </p>
      </article>

      <article className="painel config-secao">
        <header className="painel-cabecalho">
          <h3>Preferências</h3>
        </header>
        <div className="config-preferencias">
          <label>
            <span>Tema</span>
            <select value={preferencias.tema} onChange={(e) => salvarPreferencias({ tema: e.target.value as Tema })}>
              {TEMAS.map((tema) => (
                <option key={tema} value={tema}>
                  {ROTULO_TEMA[tema]}
                </option>
              ))}
            </select>
          </label>
          <label className="config-marcar">
            <input type="checkbox" checked={preferencias.mica} onChange={(e) => salvarPreferencias({ mica: e.target.checked })} />
            <span>Material Mica</span>
          </label>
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
          {preferencias.mica && !micaLigada() && 'A Mica só existe no Windows 11; aqui ela fica desligada. '}
          Fonte que não estiver instalada cai na JetBrains Mono. As durações valem no próximo modo foco (Ctrl+Shift+F).
        </p>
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
