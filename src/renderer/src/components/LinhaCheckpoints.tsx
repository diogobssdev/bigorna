import { useCallback, useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { LIMITES_CHECKPOINT, type Checkpoint, type OrigemCheckpoint, type Projeto, type ResultadoVolta } from '../../../shared/api'
import { mensagemDeErro, quando, useLinhaDoTempo } from '../dados'
import { DialogoConfirmar } from './DialogoConfirmar'
import { Icon } from './Icon'
import { Ilustracao } from './Ilustracao'

interface LinhaCheckpointsProps {
  aberto: boolean
  /** null: aba fora de projeto (checkpoints são por projeto). */
  projeto: Projeto | null
  onFechar: () => void
}

const ROTULO_ORIGEM: Record<OrigemCheckpoint, string> = {
  tarefa: 'início de tarefa',
  manual: 'feito por você',
  'antes-de-voltar': 'antes de voltar',
  aprovado: 'depois de aprovar'
}

function dataHora(iso: string): string {
  return new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
}

function mudados(n: number | null): string {
  if (n === null) return 'não deu para contar'
  if (n === 0) return 'igual a agora'
  return n === 1 ? '1 arquivo mudou depois' : `${n} arquivos mudaram depois`
}

type Pedido = { tipo: 'voltar'; alvo: Checkpoint } | { tipo: 'iniciar-git' } | null

/**
 * Linha do tempo dos checkpoints do projeto. Voltar pede confirmação e
 * guarda antes o estado atual, então toda volta tem um "desfazer".
 */
export function LinhaCheckpoints({ aberto, projeto, onFechar }: LinhaCheckpointsProps): React.JSX.Element {
  const { linha, erro: erroLeitura } = useLinhaDoTempo(projeto?.id ?? null, aberto)
  const [descricao, setDescricao] = useState('')
  const [erro, setErro] = useState<string | null>(null)
  const [ocupado, setOcupado] = useState(false)
  const [pedido, setPedido] = useState<Pedido>(null)
  const [ultimaVolta, setUltimaVolta] = useState<{ alvo: number; resultado: ResultadoVolta } | null>(null)
  const cancelar = useCallback(() => setPedido(null), [])

  useEffect(() => {
    if (!aberto || pedido) return
    const aoTeclar = (evento: KeyboardEvent): void => {
      if (evento.key === 'Escape' && !evento.defaultPrevented) onFechar()
    }
    window.addEventListener('keydown', aoTeclar)
    return () => window.removeEventListener('keydown', aoTeclar)
  }, [aberto, pedido, onFechar])

  // Trocar de projeto apaga o recado da volta anterior.
  useEffect(() => setUltimaVolta(null), [projeto?.id])

  const executar = (trabalho: Promise<unknown>): Promise<void> => {
    setErro(null)
    setOcupado(true)
    return trabalho
      .then(() => undefined)
      .catch((e: unknown) => setErro(mensagemDeErro(e)))
      .finally(() => setOcupado(false))
  }

  const criar = (evento: React.FormEvent): void => {
    evento.preventDefault()
    if (!projeto) return
    void executar(window.bigorna.checkpoints.criar(projeto.id, descricao).then(() => setDescricao('')))
  }

  const confirmar = (): void => {
    if (!pedido || !projeto) return
    if (pedido.tipo === 'iniciar-git') {
      void executar(window.bigorna.checkpoints.iniciarGit(projeto.id)).then(() => setPedido(null))
      return
    }
    const alvo = pedido.alvo
    void executar(
      window.bigorna.checkpoints.voltar(alvo.id).then((resultado) => setUltimaVolta({ alvo: alvo.id, resultado }))
    ).then(() => setPedido(null))
  }

  const checkpoints = linha?.checkpoints ?? []

  return createPortal(
    <aside
      className="painel-card painel-historico"
      data-aberto={aberto || undefined}
      data-sobrepoe={aberto || undefined}
      aria-hidden={!aberto}
      aria-label="Checkpoints do projeto"
      inert={!aberto}
    >
      <div className="painel-card-conteudo">
        <header className="painel-card-topo">
          <Icon nome="marco" tamanho={16} />
          <h2 className="historico-titulo">Checkpoints{projeto ? ` · ${projeto.nome}` : ''}</h2>
          <button type="button" className="icone-botao" onClick={onFechar} aria-label="Fechar" title="Fechar (Esc)">
            <Icon nome="fechar" tamanho={16} />
          </button>
        </header>

        {!projeto && (
          <div className="historico-vazio">
            <Ilustracao nome="forja" tamanho="pequena" />
            <p>Checkpoints são por projeto. Abra um terminal num projeto (as abas de cima) para ver e criar os dele.</p>
          </div>
        )}

        {projeto && linha?.estado === 'sem-pasta' && <p className="historico-erro">A pasta do projeto não existe mais: {linha.pasta}</p>}

        {projeto && linha?.estado === 'sem-git' && (
          <div className="checkpoint-sem-git">
            <p>
              <strong>{projeto.nome} não é um repositório Git.</strong> Checkpoints e o painel de revisão guardam o estado dos arquivos com o
              Git, sem mexer no histórico.
            </p>
            <button type="button" className="botao botao-brasa" onClick={() => setPedido({ tipo: 'iniciar-git' })}>
              Iniciar um repositório aqui
            </button>
          </div>
        )}

        {projeto && linha?.estado === 'ok' && (
          <>
            <p className="historico-dica">
              A Bigorna guarda um checkpoint antes de cada tarefa da IA. Voltar não apaga nada: o estado de agora vira um checkpoint antes.
            </p>
            <form className="checkpoint-novo" onSubmit={criar}>
              <input
                className="campo-texto"
                value={descricao}
                onChange={(e) => setDescricao(e.target.value)}
                maxLength={LIMITES_CHECKPOINT.descricao}
                placeholder="O que tem de bom aqui? (opcional)"
                aria-label="Descrição do checkpoint"
              />
              <button type="submit" className="botao botao-brasa" disabled={ocupado}>
                <Icon nome="marco" tamanho={14} /> Criar checkpoint
              </button>
            </form>
          </>
        )}

        {(erro ?? erroLeitura) && (
          <p className="historico-erro" role="alert">
            {erro ?? erroLeitura}
          </p>
        )}

        {ultimaVolta && (
          <div className="checkpoint-volta" role="status">
            <p>
              Arquivos como no checkpoint #{ultimaVolta.alvo}: {ultimaVolta.resultado.restaurados}{' '}
              {ultimaVolta.resultado.restaurados === 1 ? 'restaurado' : 'restaurados'}, {ultimaVolta.resultado.apagados}{' '}
              {ultimaVolta.resultado.apagados === 1 ? 'apagado' : 'apagados'}.
              {ultimaVolta.resultado.commitsDepois && ' Os commits feitos depois continuam na branch; só os arquivos voltaram.'}
            </p>
            <button
              type="button"
              className="botao"
              disabled={ocupado}
              onClick={() => setPedido({ tipo: 'voltar', alvo: ultimaVolta.resultado.seguranca })}
            >
              <Icon nome="desfazer" tamanho={14} /> Desfazer a volta
            </button>
          </div>
        )}

        {projeto && linha?.estado === 'ok' && checkpoints.length === 0 && (
          <div className="historico-vazio">
            <Ilustracao nome="forja" tamanho="pequena" />
            <p>Nenhum checkpoint ainda. O primeiro sai quando a IA começar uma tarefa, ou agora mesmo, no botão acima.</p>
          </div>
        )}

        <ol className="historico-lista checkpoint-lista">
          {checkpoints.map((c) => (
            <li key={c.id} className="historico-item checkpoint-item" data-origem={c.origem}>
              <p className="historico-pedido">
                <span className="numero">#{c.id}</span> {c.descricao || ROTULO_ORIGEM[c.origem]}
              </p>
              <p className="historico-meta">
                <time dateTime={c.criadoEm} title={quando(c.criadoEm)}>
                  {dataHora(c.criadoEm)}
                </time>
                <span className="chip">{ROTULO_ORIGEM[c.origem]}</span>
                {c.cardId && (
                  <span title={c.tituloCard ?? ''}>
                    <span className="kcard-id">{c.cardId}</span> {c.tituloCard}
                  </span>
                )}
                <span data-mudou={c.mudadosDepois ? true : undefined}>{mudados(c.mudadosDepois)}</span>
                {projeto && c.pasta.toLowerCase() !== projeto.pasta.toLowerCase() && (
                  <span title={c.pasta}>
                    <Icon nome="pasta" tamanho={12} /> worktree
                  </span>
                )}
              </p>
              <div className="historico-acoes">
                <button
                  type="button"
                  className="botao"
                  disabled={ocupado || c.mudadosDepois === 0}
                  onClick={() => setPedido({ tipo: 'voltar', alvo: c })}
                  title={c.mudadosDepois === 0 ? 'Os arquivos já estão assim' : 'Deixar os arquivos como neste checkpoint'}
                >
                  <Icon nome="desfazer" tamanho={14} /> Voltar
                </button>
              </div>
            </li>
          ))}
        </ol>
        {linha?.estado === 'ok' && checkpoints.length > 0 && (
          <p className="dica">Guarda os últimos {linha.maximo}; os mais antigos saem sozinhos. Mude em Configurações.</p>
        )}
      </div>

      <DialogoConfirmar
        aberto={pedido?.tipo === 'voltar'}
        titulo={pedido?.tipo === 'voltar' ? `Voltar ao checkpoint #${pedido.alvo.id}?` : ''}
        confirmar="Voltar os arquivos"
        perigo
        ocupado={ocupado}
        onConfirmar={confirmar}
        onCancelar={cancelar}
      >
        {pedido?.tipo === 'voltar' && (
          <>
            <p>
              Os arquivos ficam como em {dataHora(pedido.alvo.criadoEm)}
              {pedido.alvo.mudadosDepois ? ` (${mudados(pedido.alvo.mudadosDepois)})` : ''}.
            </p>
            <p>
              Antes, a Bigorna guarda o estado de agora num checkpoint novo, para você poder desfazer. Commits, branches e arquivos ignorados pelo
              Git não mudam.
            </p>
          </>
        )}
      </DialogoConfirmar>

      <DialogoConfirmar
        aberto={pedido?.tipo === 'iniciar-git'}
        titulo="Iniciar um repositório Git?"
        confirmar="Iniciar repositório"
        ocupado={ocupado}
        onConfirmar={confirmar}
        onCancelar={cancelar}
      >
        <p>Roda git init em {projeto?.pasta}. Nada é commitado nem enviado para lugar nenhum.</p>
      </DialogoConfirmar>
    </aside>,
    document.body
  )
}
