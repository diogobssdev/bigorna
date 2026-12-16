import { useState } from 'react'
import { createPortal } from 'react-dom'
import type { Automacao, Disparo } from '../../../shared/api'
import { mensagemDeErro, quando, useAutomacoes, useProjetos } from '../dados'
import { Icon } from './Icon'

/** O último recado já visto, para não mostrar o mesmo de novo a cada tela. */
const CHAVE_VISTO = 'bigorna.automacoes.recadoVisto'
/** Recado mais velho que isso já perdeu a graça. */
const VALIDADE_RECADO_MS = 12 * 60 * 60 * 1000

function lerVisto(): number {
  const n = Number(localStorage.getItem(CHAVE_VISTO))
  return Number.isFinite(n) ? n : 0
}

interface AvisosAutomacaoProps {
  onAbrirSprint: () => void
  /** Aviso de outra origem (a atualização do app) no alto da mesma pilha. */
  topo?: React.JSX.Element | null
}

/**
 * Pedidos de confirmação dos bots e recados das tarefas, em qualquer tela.
 * Nada roda sem o seu sim enquanto o bot pedir confirmação.
 */
export function AvisosAutomacao({ onAbrirSprint, topo = null }: AvisosAutomacaoProps): React.JSX.Element | null {
  const { disparos, automacoes } = useAutomacoes()
  const projetos = useProjetos()
  const [erro, setErro] = useState<string | null>(null)
  const [visto, setVisto] = useState(lerVisto)

  // Um aviso por vez, o mais antigo primeiro: vários empilhados cobririam a tela.
  const esperando = disparos.filter((d) => d.estado === 'pendente').reverse()
  const pendente = esperando[0]
  const recado = disparos.find(
    (d) =>
      d.estado === 'executado' &&
      d.mensagem !== '' &&
      d.id > visto &&
      automacoes.find((a) => a.id === d.automacaoId)?.acao === 'tarefas' &&
      Date.now() - new Date(d.criadoEm).getTime() < VALIDADE_RECADO_MS
  )
  if (!pendente && !recado && !topo) return null

  const responder = (acao: Promise<void>): void => {
    setErro(null)
    acao.catch((e: unknown) => setErro(mensagemDeErro(e)))
  }
  const dispensar = (id: number): void => {
    localStorage.setItem(CHAVE_VISTO, String(id))
    setVisto(id)
  }
  const nomeProjeto = (id: string | null): string | null => (id ? (projetos.find((p) => p.id === id)?.nome ?? null) : null)

  const pedido = (d: Disparo, regra: Automacao | undefined): React.JSX.Element => {
    const onde = d.cardId ? `em ${d.cardId} · ${d.tituloCard ?? ''}` : nomeProjeto(d.projetoId) ? `em ${nomeProjeto(d.projetoId)}` : ''
    if (regra?.acao === 'comando') {
      return (
        <>
          <span>Quer rodar este comando {onde}:</span>
          <code className="aviso-automacao-comando">{d.mensagem || regra.alvo}</code>
        </>
      )
    }
    const oQue = regra?.acao === 'agente' ? `chamar o agente ${regra.alvo}` : regra?.acao === 'tarefas' ? 'mandar as tarefas do dia' : 'comentar'
    return (
      <span>
        Quer {oQue} {onde}
      </span>
    )
  }

  // Portal: a animação de entrada da tela prende position: fixed dentro dela.
  return createPortal(
    <div className="avisos-automacao" data-sobrepoe role="region" aria-label="Avisos">
      {topo}
      {erro && <p className="aviso">{erro}</p>}
      {recado && (
        <div key={`r${recado.id}`} className="aviso-automacao aviso-recado" role="status" aria-label={recado.nomeAutomacao}>
          <Icon nome="mensagem" tamanho={16} />
          <div className="aviso-automacao-texto">
            <strong>{recado.nomeAutomacao}</strong>
            <span>{recado.detalhe}</span>
            <ul className="aviso-recado-linhas">
              {recado.mensagem.split('\n').map((linha) => {
                const [coluna, resto] = linha.split(/: (.*)/s)
                return (
                  <li key={linha} title={linha}>
                    <strong>{coluna}</strong> {resto}
                  </li>
                )
              })}
            </ul>
            <small>{quando(recado.criadoEm)}</small>
          </div>
          <div className="aviso-automacao-acoes">
            <button
              type="button"
              className="botao"
              onClick={() => {
                dispensar(recado.id)
                onAbrirSprint()
              }}
            >
              Ver Sprint
            </button>
            <button type="button" className="botao botao-fantasma" onClick={() => dispensar(recado.id)}>
              Ok
            </button>
          </div>
        </div>
      )}
      {pendente && (
        <div key={pendente.id} className="aviso-automacao" role="alertdialog" aria-label={`Bot ${pendente.nomeAutomacao}`}>
          <Icon nome="raio" tamanho={16} />
          <div className="aviso-automacao-texto">
            <strong>{pendente.nomeAutomacao}</strong>
            {pedido(pendente, automacoes.find((a) => a.id === pendente.automacaoId))}
            <small>
              {quando(pendente.criadoEm)}
              {(() => {
                const regra = automacoes.find((a) => a.id === pendente.automacaoId)
                return regra ? ` · ${regra.hoje} de ${regra.limiteDia} hoje` : ''
              })()}
            </small>
          </div>
          <div className="aviso-automacao-acoes">
            <button type="button" className="botao" onClick={() => responder(window.bigorna.automacoes.recusar(pendente.id))}>
              Agora não
            </button>
            <button type="button" className="botao botao-brasa" onClick={() => responder(window.bigorna.automacoes.confirmar(pendente.id))}>
              Rodar
            </button>
          </div>
        </div>
      )}
      {esperando.length > 1 && <span className="avisos-automacao-mais">mais {esperando.length - 1} esperando · veja em Automações</span>}
    </div>,
    document.body
  )
}
