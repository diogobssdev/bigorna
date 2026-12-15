import { useState } from 'react'
import { createPortal } from 'react-dom'
import { mensagemDeErro, quando, useAutomacoes } from '../dados'
import { Icon } from './Icon'

/**
 * Pedidos de confirmação das automações, em qualquer tela. Nada roda sem o
 * seu sim enquanto a regra pedir confirmação.
 */
export function AvisosAutomacao(): React.JSX.Element | null {
  const { disparos, automacoes } = useAutomacoes()
  const [erro, setErro] = useState<string | null>(null)
  // Um aviso por vez, o mais antigo primeiro: vários empilhados cobririam a tela.
  const esperando = disparos.filter((d) => d.estado === 'pendente').reverse()
  const pendentes = esperando.slice(0, 1)
  if (pendentes.length === 0) return null

  const responder = (acao: Promise<void>): void => {
    setErro(null)
    acao.catch((e: unknown) => setErro(mensagemDeErro(e)))
  }

  // Portal: a animação de entrada da tela prende position: fixed dentro dela.
  return createPortal(
    <div className="avisos-automacao" data-sobrepoe role="region" aria-label="Automações esperando você">
      {erro && <p className="aviso">{erro}</p>}
      {pendentes.map((d) => {
        const regra = automacoes.find((a) => a.id === d.automacaoId)
        const oQue = regra?.acao === 'agente' ? `rodar o agente ${regra.alvo}` : 'comentar no card'
        return (
          <div key={d.id} className="aviso-automacao" role="alertdialog" aria-label={`Automação ${d.nomeAutomacao}`}>
            <Icon nome="raio" tamanho={16} />
            <div className="aviso-automacao-texto">
              <strong>{d.nomeAutomacao}</strong>
              <span>
                Quer {oQue} em {d.cardId} · {d.tituloCard}
              </span>
              <small>
                {quando(d.criadoEm)}
                {regra ? ` · ${regra.hoje} de ${regra.limiteDia} hoje` : ''}
              </small>
            </div>
            <div className="aviso-automacao-acoes">
              <button type="button" className="botao" onClick={() => responder(window.bigorna.automacoes.recusar(d.id))}>
                Agora não
              </button>
              <button type="button" className="botao botao-brasa" onClick={() => responder(window.bigorna.automacoes.confirmar(d.id))}>
                Rodar
              </button>
            </div>
          </div>
        )
      })}
      {esperando.length > 1 && (
        <span className="avisos-automacao-mais">
          mais {esperando.length - 1} esperando · veja em Automações
        </span>
      )}
    </div>,
    document.body
  )
}
