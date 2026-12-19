import { RANKS, desbloqueadas, rankDe, type EscolhaSkin as Escolha } from '../../../shared/ranks'
import { salvarPreferencias, usePreferencias } from '../preferencias'
import { useEvolucao } from '../dados'
import { BigornaHero } from './BigornaHero'

/** Escolher a bigorna da Home entre as skins já desbloqueadas (ou seguir o rank). */
export function EscolhaSkin(): React.JSX.Element {
  const { skinBigorna } = usePreferencias()
  const xp = useEvolucao()?.xpTotal ?? 0
  const liberadas = new Set(desbloqueadas(xp).map((r) => r.id))
  const escolher = (escolha: Escolha): void => salvarPreferencias({ skinBigorna: escolha })

  return (
    <fieldset className="escolha-skin">
      <legend>Bigorna da Home</legend>
      <div className="escolha-skin-opcoes" role="radiogroup" aria-label="Bigorna da Home">
        <button type="button" role="radio" aria-checked={skinBigorna === 'auto'} className="escolha-skin-opcao" onClick={() => escolher('auto')}>
          <BigornaHero skin={rankDe(xp).id} estatica className="skin-miniatura" />
          <span>Seguir meu rank</span>
        </button>
        {RANKS.map((rank) => {
          const livre = liberadas.has(rank.id)
          return (
            <button
              key={rank.id}
              type="button"
              role="radio"
              aria-checked={skinBigorna === rank.id}
              className="escolha-skin-opcao"
              disabled={!livre}
              onClick={() => escolher(rank.id)}
              title={livre ? `Usar a bigorna de ${rank.nome.toLowerCase()}` : `Libera com ${rank.desde} XP`}
            >
              <BigornaHero skin={rank.id} estatica className="skin-miniatura" />
              <span>{rank.nome}</span>
              {!livre && <small className="numero">{rank.desde} XP</small>}
            </button>
          )
        })}
      </div>
    </fieldset>
  )
}
