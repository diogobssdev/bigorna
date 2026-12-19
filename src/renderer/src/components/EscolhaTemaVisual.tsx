import { ID_PADRAO } from '../../../shared/temas'
import { salvarPreferencias, temaEfetivo, usePreferencias } from '../preferencias'
import { TEMAS_VISUAIS, temaDoMomento } from '../temas'

const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']

function quandoEntra(id: string): string {
  const tema = TEMAS_VISUAIS.find((t) => t.id === id)
  const periodo = tema?.periodo
  if (!periodo) return ''
  if (periodo.tipo === 'pascoa') return ' (semana da Páscoa)'
  const data = (mmdd: string): string => `${Number(mmdd.slice(3))} ${MESES[Number(mmdd.slice(0, 2)) - 1]}`
  return ` (${data(periodo.inicio)} a ${data(periodo.fim)})`
}

/** Tema da oficina: fixo ou pelas datas. */
export function EscolhaTemaVisual(): React.JSX.Element {
  const { tema, temaVisual, temasAutomaticos } = usePreferencias()
  const agora = temaDoMomento({ automaticos: temasAutomaticos, fixo: temaVisual })
  const claro = temaEfetivo(tema) === 'claro'

  return (
    <>
      <label>
        <span>Tema da oficina</span>
        <select value={temaVisual} onChange={(e) => salvarPreferencias({ temaVisual: e.target.value })}>
          {TEMAS_VISUAIS.map((t) => (
            <option key={t.id} value={t.id} title={t.descricao}>
              {t.id === ID_PADRAO ? `${t.nome} (padrão)` : t.nome}
              {quandoEntra(t.id)}
            </option>
          ))}
        </select>
      </label>
      <label className="config-marcar">
        <input
          type="checkbox"
          checked={temasAutomaticos}
          onChange={(e) => salvarPreferencias({ temasAutomaticos: e.target.checked })}
        />
        <span>Temas de datas entram sozinhos</span>
      </label>
      <p className="dica config-tema-agora">
        {agora ? `Agora: ${agora.nome}. ${agora.descricao}` : 'Agora: a oficina de sempre.'}
        {temaVisual === ID_PADRAO && temasAutomaticos ? ' As datas são calculadas pelo relógio do computador.' : ''}
        {claro && agora ? ' No tema claro, só a ambientação da Home muda.' : ''}
      </p>
    </>
  )
}
