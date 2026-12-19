import { useCallback, useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { LIMITES_REVISAO, type ResultadoVolta, type RevisaoTarefa } from '../../../shared/api'
import type { ArquivoDiff, EstadoArquivoDiff } from '../../../shared/diff'
import { mensagemDeErro } from '../dados'
import { RECADO_COLAGEM, colarNoTerminal } from '../terminais'
import { DialogoConfirmar } from './DialogoConfirmar'
import { Icon } from './Icon'
import { VisorDiff, type ModoDiff } from './VisorDiff'

interface PainelRevisaoProps {
  /** Aba revisada (id da sessão do main); null fecha o painel. */
  terminalId: number | null
  onFechar: () => void
}

const LETRA: Record<EstadoArquivoDiff, string> = { criado: 'A', alterado: 'M', apagado: 'D', renomeado: 'R' }
const ROTULO: Record<EstadoArquivoDiff, string> = { criado: 'criado', alterado: 'alterado', apagado: 'apagado', renomeado: 'renomeado' }
const CHAVE_MODO = 'bigorna.revisao.modo'

function contarArquivos(n: number, um: string, varios: string): string {
  return n === 1 ? `1 arquivo ${um}` : `${n} arquivos ${varios}`
}

type Recado = { tipo: 'ok' | 'erro'; texto: string } | null

/**
 * O que a IA mudou desde o checkpoint do início da tarefa, com as decisões
 * de quem revisa: aprovar (tudo ou parte), desfazer ou pedir ajuste.
 */
export function PainelRevisao({ terminalId, onFechar }: PainelRevisaoProps): React.JSX.Element {
  const aberto = terminalId !== null
  const [revisao, setRevisao] = useState<RevisaoTarefa | null>(null)
  const [carregando, setCarregando] = useState(false)
  const [escolhidos, setEscolhidos] = useState<Set<string>>(new Set())
  const [atual, setAtual] = useState<string | null>(null)
  const [modo, setModo] = useState<ModoDiff>(() => (localStorage.getItem(CHAVE_MODO) === 'lado' ? 'lado' : 'unificado'))
  const [mensagem, setMensagem] = useState('')
  const [ajuste, setAjuste] = useState('')
  const [pedindoAjuste, setPedindoAjuste] = useState(false)
  const [confirmarDesfazer, setConfirmarDesfazer] = useState(false)
  const [ocupado, setOcupado] = useState(false)
  const [recado, setRecado] = useState<Recado>(null)
  const [volta, setVolta] = useState<ResultadoVolta | null>(null)

  const carregar = useCallback(
    (manterMensagem: boolean) => {
      if (terminalId === null) return
      setCarregando(true)
      window.bigorna.revisao
        .ler(terminalId)
        .then((lida) => {
          setRevisao(lida)
          setEscolhidos(new Set(lida.arquivos.map((a) => a.caminho)))
          setAtual((anterior) => (anterior && lida.arquivos.some((a) => a.caminho === anterior) ? anterior : (lida.arquivos[0]?.caminho ?? null)))
          if (!manterMensagem) setMensagem(lida.mensagemSugerida)
        })
        .catch((e: unknown) => setRecado({ tipo: 'erro', texto: mensagemDeErro(e) }))
        .finally(() => setCarregando(false))
    },
    [terminalId]
  )

  useEffect(() => {
    setRecado(null)
    setVolta(null)
    setPedindoAjuste(false)
    setRevisao(null)
    carregar(false)
  }, [carregar])

  useEffect(() => {
    if (!aberto || confirmarDesfazer) return
    const aoTeclar = (evento: KeyboardEvent): void => {
      if (evento.key === 'Escape' && !evento.defaultPrevented) onFechar()
    }
    window.addEventListener('keydown', aoTeclar)
    return () => window.removeEventListener('keydown', aoTeclar)
  }, [aberto, confirmarDesfazer, onFechar])

  const arquivos = revisao?.arquivos ?? []
  const arquivoAtual = useMemo(() => arquivos.find((a) => a.caminho === atual) ?? null, [arquivos, atual])
  const todos = arquivos.length > 0 && escolhidos.size === arquivos.length

  const trocarModo = (novo: ModoDiff): void => {
    localStorage.setItem(CHAVE_MODO, novo)
    setModo(novo)
  }

  const alternar = (caminho: string): void => {
    setEscolhidos((atuais) => {
      const novos = new Set(atuais)
      if (novos.has(caminho)) novos.delete(caminho)
      else novos.add(caminho)
      return novos
    })
  }

  const agir = (trabalho: Promise<void>): void => {
    setRecado(null)
    setOcupado(true)
    trabalho.catch((e: unknown) => setRecado({ tipo: 'erro', texto: mensagemDeErro(e) })).finally(() => setOcupado(false))
  }

  const aprovar = (): void => {
    if (terminalId === null) return
    const caminhos = todos ? null : arquivos.filter((a) => escolhidos.has(a.caminho)).map((a) => a.caminho)
    agir(
      window.bigorna.revisao.aprovar(terminalId, caminhos, mensagem).then(({ commit }) => {
        const card = revisao?.cardId ? ` ${revisao.cardId} foi para Feito.` : ''
        setRecado({ tipo: 'ok', texto: `Commit ${commit.slice(0, 7)} feito.${card}` })
        carregar(false)
      })
    )
  }

  const desfazer = (): void => {
    if (terminalId === null) return
    agir(
      window.bigorna.revisao.desfazer(terminalId).then((resultado) => {
        setConfirmarDesfazer(false)
        setVolta(resultado)
        carregar(false)
      })
    )
  }

  const desfazerVolta = (): void => {
    if (!volta) return
    agir(
      window.bigorna.checkpoints.voltar(volta.seguranca.id).then(() => {
        setVolta(null)
        setRecado({ tipo: 'ok', texto: 'As mudanças da tarefa voltaram.' })
        carregar(true)
      })
    )
  }

  const marcarInicio = (): void => {
    if (terminalId === null) return
    agir(window.bigorna.revisao.marcarInicio(terminalId).then(() => carregar(false)))
  }

  const enviarAjuste = (evento: { preventDefault: () => void }): void => {
    evento.preventDefault()
    if (terminalId === null || !ajuste.trim()) return
    const foco = arquivoAtual ? `Sobre ${arquivoAtual.caminho}: ` : ''
    const colou = colarNoTerminal(terminalId, `${foco}${ajuste.trim()}`, true)
    if (colou !== 'ok') {
      setRecado({ tipo: 'erro', texto: RECADO_COLAGEM[colou] })
      return
    }
    setAjuste('')
    setPedindoAjuste(false)
    onFechar()
  }

  const nEscolhidos = escolhidos.size
  const podeAprovar = revisao?.estado === 'ok' && nEscolhidos > 0 && mensagem.trim().length > 0 && !ocupado

  return createPortal(
    <aside
      className="painel-revisao"
      data-aberto={aberto || undefined}
      data-sobrepoe={aberto || undefined}
      aria-hidden={!aberto}
      aria-label="Revisão da tarefa"
      inert={!aberto}
    >
      <header className="revisao-topo">
        <Icon nome="diff" tamanho={18} />
        <div className="revisao-titulo">
          <h2>Revisão da tarefa</h2>
          <p>
            {revisao?.cardId && (
              <>
                <span className="kcard-id">{revisao.cardId}</span> {revisao.tituloCard} ·{' '}
              </>
            )}
            {revisao?.checkpoint ? `desde o checkpoint #${revisao.checkpoint.id}` : 'sem checkpoint de início'}
          </p>
        </div>
        <button type="button" className="icone-botao" onClick={() => carregar(true)} aria-label="Ler de novo" title="Ler de novo">
          <Icon nome="recarregar" tamanho={16} />
        </button>
        <button type="button" className="icone-botao" onClick={onFechar} aria-label="Fechar" title="Fechar (Esc)">
          <Icon nome="fechar" tamanho={16} />
        </button>
      </header>

      {recado && (
        <p className={recado.tipo === 'erro' ? 'revisao-recado revisao-recado-erro' : 'revisao-recado'} role={recado.tipo === 'erro' ? 'alert' : 'status'}>
          {recado.texto}
        </p>
      )}
      {volta && (
        <div className="revisao-recado revisao-volta" role="status">
          <span>
            Tarefa desfeita: {contarArquivos(volta.restaurados, 'restaurado', 'restaurados')}, {contarArquivos(volta.apagados, 'apagado', 'apagados')}.
            {volta.commitsDepois && ' Commits feitos durante a tarefa continuam na branch.'}
          </span>
          <button type="button" className="botao" onClick={desfazerVolta} disabled={ocupado}>
            <Icon nome="desfazer" tamanho={14} /> Trazer as mudanças de volta
          </button>
        </div>
      )}

      {revisao?.estado === 'sem-projeto' && (
        <p className="revisao-vazio">Esta aba não é de um projeto. Abra o terminal num projeto (as abas de cima) para ter checkpoints e revisão.</p>
      )}
      {revisao?.estado === 'sem-git' && (
        <p className="revisao-vazio">A pasta desta aba não é um repositório Git. Em Checkpoints dá para iniciar um.</p>
      )}
      {revisao?.estado === 'sem-base' && (
        <div className="revisao-vazio">
          <p>
            Esta aba ainda não tem checkpoint de início de tarefa. Ele sai sozinho quando você abre o Claude Code pelo botão ou manda o primeiro
            pedido; para outra CLI, marque o início antes de pedir.
          </p>
          <button type="button" className="botao botao-brasa" onClick={marcarInicio} disabled={ocupado}>
            <Icon nome="marco" tamanho={14} /> Marcar o início da tarefa agora
          </button>
        </div>
      )}
      {revisao?.estado === 'ok' && arquivos.length === 0 && (
        <div className="revisao-vazio">
          <p>Nada mudou desde o início da tarefa.</p>
          <button type="button" className="botao" onClick={marcarInicio} disabled={ocupado}>
            <Icon nome="marco" tamanho={14} /> Começar uma tarefa nova daqui
          </button>
        </div>
      )}
      {!revisao && carregando && <p className="revisao-vazio">Comparando com o checkpoint…</p>}

      {revisao?.estado === 'ok' && arquivos.length > 0 && (
        <div className="revisao-corpo">
          <nav className="revisao-arquivos" aria-label="Arquivos mudados">
            <p className="revisao-resumo">{revisao.resumo}</p>
            <label className="revisao-todos">
              <input
                type="checkbox"
                checked={todos}
                ref={(el) => {
                  if (el) el.indeterminate = nEscolhidos > 0 && !todos
                }}
                onChange={() => setEscolhidos(todos ? new Set() : new Set(arquivos.map((a) => a.caminho)))}
              />
              <span>Aprovar todos</span>
            </label>
            <ul>
              {arquivos.map((a) => (
                <ItemArquivo
                  key={a.caminho}
                  arquivo={a}
                  escolhido={escolhidos.has(a.caminho)}
                  atual={a.caminho === atual}
                  onAlternar={() => alternar(a.caminho)}
                  onVer={() => setAtual(a.caminho)}
                />
              ))}
            </ul>
          </nav>

          <section className="revisao-diff" aria-label={arquivoAtual ? `Diff de ${arquivoAtual.caminho}` : 'Diff'}>
            <div className="revisao-diff-topo">
              <code title={arquivoAtual?.caminho}>
                {arquivoAtual?.caminhoAntes && `${arquivoAtual.caminhoAntes} → `}
                {arquivoAtual?.caminho}
              </code>
              <div className="segmentado" role="group" aria-label="Como mostrar o diff">
                <button type="button" aria-pressed={modo === 'unificado'} onClick={() => trocarModo('unificado')}>
                  Unificado
                </button>
                <button type="button" aria-pressed={modo === 'lado'} onClick={() => trocarModo('lado')}>
                  Lado a lado
                </button>
              </div>
            </div>
            {arquivoAtual && <VisorDiff arquivo={arquivoAtual} modo={modo} />}
          </section>
        </div>
      )}

      {revisao?.estado === 'ok' && arquivos.length > 0 && (
        <footer className="revisao-rodape">
          {pedindoAjuste ? (
            <form className="revisao-ajuste" onSubmit={enviarAjuste}>
              <label htmlFor="revisao-ajuste">
                O que a IA precisa ajustar? Vai para o terminal desta aba{arquivoAtual ? `, citando ${arquivoAtual.caminho}` : ''}.
              </label>
              <textarea
                id="revisao-ajuste"
                className="campo-texto"
                rows={3}
                value={ajuste}
                maxLength={LIMITES_REVISAO.ajuste}
                onChange={(e) => setAjuste(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && e.ctrlKey) enviarAjuste(e)
                }}
                autoFocus
              />
              <div className="revisao-acoes">
                <button type="button" className="botao botao-fantasma" onClick={() => setPedindoAjuste(false)}>
                  Cancelar
                </button>
                <button type="submit" className="botao botao-brasa" disabled={!ajuste.trim()}>
                  <Icon nome="mensagem" tamanho={14} /> Mandar para a IA (Ctrl+Enter)
                </button>
              </div>
            </form>
          ) : (
            <>
              <label className="revisao-mensagem">
                <span>Mensagem do commit</span>
                <textarea
                  className="campo-texto"
                  rows={2}
                  value={mensagem}
                  maxLength={LIMITES_REVISAO.mensagem}
                  onChange={(e) => setMensagem(e.target.value)}
                />
              </label>
              <div className="revisao-acoes">
                <button type="button" className="botao botao-perigo" onClick={() => setConfirmarDesfazer(true)} disabled={ocupado}>
                  <Icon nome="desfazer" tamanho={14} /> Desfazer tarefa
                </button>
                <button type="button" className="botao" onClick={() => setPedindoAjuste(true)} disabled={ocupado}>
                  <Icon nome="mensagem" tamanho={14} /> Pedir ajuste
                </button>
                <button type="button" className="botao botao-brasa" onClick={aprovar} disabled={!podeAprovar}>
                  <Icon nome="check" tamanho={14} />
                  {todos ? 'Aprovar e commitar' : `Aprovar ${nEscolhidos} de ${arquivos.length}`}
                </button>
              </div>
            </>
          )}
        </footer>
      )}

      <DialogoConfirmar
        aberto={confirmarDesfazer}
        titulo="Desfazer a tarefa?"
        confirmar="Desfazer tarefa"
        perigo
        ocupado={ocupado}
        onConfirmar={desfazer}
        onCancelar={() => setConfirmarDesfazer(false)}
      >
        <p>
          Os arquivos voltam ao checkpoint #{revisao?.checkpoint?.id} ({arquivos.length === 1 ? '1 arquivo' : `${arquivos.length} arquivos`}).
          O que você tinha antes da tarefa continua.
        </p>
        <p>
          Antes, o estado de agora vira um checkpoint, então dá para trazer as mudanças de volta.
          {revisao?.cardId && !revisao.jaAprovou && ` O card ${revisao.cardId} volta para A fazer.`}
        </p>
      </DialogoConfirmar>
    </aside>,
    document.body
  )
}

interface ItemArquivoProps {
  arquivo: ArquivoDiff
  escolhido: boolean
  atual: boolean
  onAlternar: () => void
  onVer: () => void
}

function ItemArquivo({ arquivo, escolhido, atual, onAlternar, onVer }: ItemArquivoProps): React.JSX.Element {
  const nome = arquivo.caminho.split('/').at(-1) ?? arquivo.caminho
  const pasta = arquivo.caminho.slice(0, arquivo.caminho.length - nome.length)
  return (
    <li className="revisao-arquivo" data-atual={atual || undefined}>
      <input type="checkbox" checked={escolhido} onChange={onAlternar} aria-label={`Aprovar ${arquivo.caminho}`} />
      <button type="button" className="revisao-arquivo-botao" onClick={onVer} aria-current={atual || undefined} title={arquivo.caminho}>
        <span className="revisao-letra" data-estado={arquivo.estado} title={ROTULO[arquivo.estado]}>
          {LETRA[arquivo.estado]}
          <span className="sr-only"> {ROTULO[arquivo.estado]}</span>
        </span>
        <span className="revisao-arquivo-nome">
          {nome}
          {pasta && <small>{pasta}</small>}
        </span>
        <span className="revisao-contagem numero">
          {arquivo.binario ? (
            'bin'
          ) : (
            <>
              <span data-tipo="entrou">+{arquivo.entrou}</span> <span data-tipo="saiu">−{arquivo.saiu}</span>
            </>
          )}
        </span>
      </button>
    </li>
  )
}
