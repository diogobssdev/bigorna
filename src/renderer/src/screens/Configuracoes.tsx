import { useEffect, useState } from 'react'
import { LIMITE_NOME_PERFIL, MODOS_PERMISSAO, PERFIL_PADRAO, type EstadoAtualizacao, type ModoPermissao } from '../../../shared/api'
import { Icon } from '../components/Icon'
import { EscolhaSkin } from '../components/EscolhaSkin'
import { SecaoAvisos } from '../components/SecaoAvisos'
import { EscolhaTemaVisual } from '../components/EscolhaTemaVisual'
import { TopBar } from '../components/TopBar'
import { mensagemDeErro, useAtualizacao, usePerfis, useProjetos } from '../dados'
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
                    <label>
                      <span>Checkpoints guardados</span>
                      <select
                        value={p.checkpointsMax}
                        onChange={(e) => tentar(window.bigorna.projetos.configurar(p.id, { checkpointsMax: Number(e.target.value) }))}
                      >
                        {[...new Set([10, 25, 50, 100, 200, p.checkpointsMax])]
                          .sort((a, b) => a - b)
                          .map((n) => (
                            <option key={n} value={n}>
                              Os últimos {n}
                            </option>
                          ))}
                      </select>
                    </label>
                  </div>
                  <p className="dica" data-atencao={p.modoPermissao === 'acceptEdits' || p.modoPermissao === 'auto' || undefined}>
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
              checked={preferencias.oficina3d}
              onChange={(e) => salvarPreferencias({ oficina3d: e.target.checked })}
            />
            <span>Oficina 3D atrás das telas</span>
          </label>
          <EscolhaTemaVisual />
          <EscolhaSkin />
          <label className="config-marcar">
            <input
              type="checkbox"
              checked={preferencias.faiscas}
              onChange={(e) => salvarPreferencias({ faiscas: e.target.checked })}
            />
            <span>Faíscas ao forjar um card</span>
          </label>
          <label className="config-marcar">
            <input
              type="checkbox"
              checked={preferencias.revisaoAutomatica}
              onChange={(e) => salvarPreferencias({ revisaoAutomatica: e.target.checked })}
            />
            <span>Abrir a revisão sozinho quando a IA terminar</span>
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

      <SecaoAvisos />
      <SecaoAtualizacao ligada={preferencias.procurarAtualizacao} />
    </section>
  )
}

function textoDaAtualizacao(estado: EstadoAtualizacao): string {
  switch (estado.fase) {
    case 'indisponivel':
      return 'Só o app instalado se atualiza; no npm run dev, use o git.'
    case 'parada':
      return 'Ainda não procurou nesta sessão.'
    case 'procurando':
      return 'Procurando versão nova…'
    case 'em-dia':
      return 'Você está na versão mais nova.'
    case 'baixando':
      return `Baixando a ${estado.versao ?? 'versão nova'}… ${estado.progresso ?? 0}%`
    case 'pronta':
      return `A ${estado.versao ?? 'versão nova'} está pronta para instalar.`
    case 'erro':
      return `Não deu para atualizar: ${estado.erro ?? 'erro desconhecido'}`
  }
}

/** Versão atual, procurar agora e a preferência de procurar sozinho. */
function SecaoAtualizacao({ ligada }: { ligada: boolean }): React.JSX.Element {
  const estado = useAtualizacao()
  const [versao, setVersao] = useState<string | null>(null)
  useEffect(() => {
    window.bigorna
      .getAppInfo()
      .then((info) => setVersao(info.version))
      .catch(() => undefined)
  }, [])
  const ocupada = estado.fase === 'procurando' || estado.fase === 'baixando'

  return (
    <article className="painel config-secao">
      <header className="painel-cabecalho">
        <h3>Atualizações</h3>
      </header>
      <p className="config-texto">
        <span>
          Versão instalada: <strong className="numero">{versao ?? '…'}</strong>. As versões novas vêm do GitHub Releases da
          Bigorna, baixam em segundo plano e só entram quando você reinicia ou fecha o app.
        </span>
      </p>
      <div className="config-preferencias">
        <label className="config-marcar">
          <input type="checkbox" checked={ligada} onChange={(e) => salvarPreferencias({ procurarAtualizacao: e.target.checked })} />
          <span>Procurar sozinho ao abrir e a cada 4 horas</span>
        </label>
        {estado.fase === 'pronta' ? (
          <button type="button" className="botao botao-brasa" onClick={() => void window.bigorna.atualizacao.instalar()}>
            <Icon nome="baixar" tamanho={14} />
            Reiniciar e atualizar
          </button>
        ) : (
          <button
            type="button"
            className="botao"
            disabled={estado.fase === 'indisponivel' || ocupada}
            onClick={() => void window.bigorna.atualizacao.procurar()}
          >
            <Icon nome="recarregar" tamanho={14} />
            Procurar agora
          </button>
        )}
      </div>
      <p className="dica" role="status" data-atencao={estado.fase === 'erro' || undefined}>
        {textoDaAtualizacao(estado)} A procura só manda ao GitHub a versão que você usa.
      </p>
    </article>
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
