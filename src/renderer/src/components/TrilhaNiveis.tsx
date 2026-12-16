import { useState } from 'react'
import type { Marco } from '../../../shared/api'
import { NIVEIS, dataCurta, nivelDe } from '../evolucao'
import { Icon } from './Icon'

interface TrilhaNiveisProps {
  xp: number
  marcos: Marco[]
}

/**
 * A trilha Aprendiz → Mestre ferreiro: cada trecho é um nível, a brasa mostra
 * onde você está, e os marcos atingidos ficam pregados no XP em que
 * aconteceram. Embaixo, os próximos marcos e quanto falta.
 */
export function TrilhaNiveis({ xp, marcos }: TrilhaNiveisProps): React.JSX.Element {
  const topo = NIVEIS[NIVEIS.length - 1].desde
  // Cada nível ganha o mesmo espaço: os primeiros não somem perto dos últimos.
  const posicao = (valor: number): number => {
    const i = Math.max(NIVEIS.findLastIndex((n) => valor >= n.desde), 0)
    if (i === NIVEIS.length - 1) return 1
    const atual = NIVEIS[i].desde
    const proximo = NIVEIS[i + 1].desde
    return (i + (valor - atual) / (proximo - atual)) / (NIVEIS.length - 1)
  }
  const nivel = nivelDe(xp)
  const [todos, setTodos] = useState(false)
  const atingidos = marcos.filter((m) => m.atingidoEm).sort((a, b) => (a.atingidoEm ?? '').localeCompare(b.atingidoEm ?? ''))
  const proximos = marcos.filter((m) => !m.atingidoEm).sort((a, b) => b.valor / b.meta - a.valor / a.meta)

  return (
    <div className="trilha">
      <div className="trilha-pista">
        <div className="trilha-trilho" aria-hidden="true">
          <span style={{ transform: `scaleX(${Math.min(posicao(xp), 1)})` }} />
        </div>
        <ol className="trilha-niveis">
          {NIVEIS.map((n, i) => (
            <li
              key={n.nome}
              style={{ left: `${(i / (NIVEIS.length - 1)) * 100}%` }}
              data-alcancado={xp >= n.desde || undefined}
              data-atual={i === nivel.indice || undefined}
            >
              <span className="trilha-nivel-ponto" aria-hidden="true" />
              <strong>{n.nome}</strong>
              <small className="numero">{n.desde} XP</small>
            </li>
          ))}
        </ol>
        {atingidos.map((m) =>
          m.xpNoMarco !== null ? (
            <span
              key={m.id}
              className="trilha-marco"
              style={{ left: `${posicao(m.xpNoMarco) * 100}%` }}
              title={`${m.titulo}: ${m.descricao} (${dataCurta(m.atingidoEm ?? '')})`}
              aria-hidden="true"
            />
          ) : null
        )}
        <span className="trilha-voce" style={{ left: `${Math.min(posicao(xp), 1) * 100}%` }} aria-hidden="true">
          <span>você · {xp} XP</span>
        </span>
      </div>
      <p className="sr-only">
        {`Você está em ${nivel.nome} com ${xp} XP${nivel.proximo ? `; ${nivel.proximo.nome} começa em ${nivel.proximo.desde} XP` : ''}. O topo da trilha é ${topo} XP.`}
      </p>

      <div className="trilha-marcos">
        <section>
          <h4>
            Conquistados <span className="contador">{atingidos.length}</span>
          </h4>
          {atingidos.length === 0 ? (
            <p className="painel-vazio">O primeiro marco chega com o primeiro card forjado.</p>
          ) : (
            <ul>
              {/* Os mais recentes primeiro: é o que acabou de acontecer que dá gás. */}
              {[...atingidos]
                .reverse()
                .slice(0, todos ? undefined : 5)
                .map((m) => (
                <li key={m.id} className="marco" data-atingido>
                  <span className="marco-selo" aria-hidden="true">
                    <Icon nome="check" tamanho={14} />
                  </span>
                  <div>
                    <strong>{m.titulo}</strong>
                    <span>{m.descricao}</span>
                  </div>
                  <time dateTime={m.atingidoEm ?? undefined}>{dataCurta(m.atingidoEm ?? '')}</time>
                </li>
                ))}
            </ul>
          )}
          {atingidos.length > 5 && (
            <button type="button" className="botao botao-fantasma trilha-ver-todos" onClick={() => setTodos((t) => !t)}>
              {todos ? 'Mostrar menos' : `Ver todos os ${atingidos.length}`}
            </button>
          )}
        </section>
        <section>
          <h4>
            Próximos <span className="contador">{proximos.length}</span>
          </h4>
          {proximos.length === 0 && <p className="painel-vazio">Todos os marcos conquistados. A forja é sua.</p>}
          <ul>
            {proximos.slice(0, 5).map((m) => (
              <li key={m.id} className="marco">
                <span className="marco-selo" aria-hidden="true">
                  <Icon nome="relogio" tamanho={14} />
                </span>
                <div>
                  <strong>{m.titulo}</strong>
                  <span>{m.descricao}</span>
                  <div className="medidor" role="meter" aria-valuemin={0} aria-valuemax={m.meta} aria-valuenow={m.valor} aria-label={m.titulo}>
                    <span style={{ transform: `scaleX(${m.valor / m.meta})` }} />
                  </div>
                </div>
                <span className="numero marco-conta">
                  {m.valor}/{m.meta}
                </span>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  )
}
