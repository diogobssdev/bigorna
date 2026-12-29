import type { LimiteIa, UsoDaConta } from '../../../shared/api'
import { quando, renovacao } from '../dados'

interface MedidorLimiteProps {
  rotulo: string
  limite: LimiteIa | null
}

/**
 * Uma janela de limite. Se ela já renovou depois da leitura, o número antigo
 * não vale mais e o novo ninguém leu: mostra isso em vez de 0%.
 */
export function MedidorLimite({ rotulo, limite }: MedidorLimiteProps): React.JSX.Element {
  const renovou = Boolean(limite?.renovaEm && new Date(limite.renovaEm).getTime() <= Date.now())
  const valor = limite && !renovou ? limite.pct : null
  return (
    <span className="limite">
      <span>{rotulo}</span>
      <span className="numero">{valor === null ? (renovou ? 'renovou' : 'sem leitura') : `${Math.round(valor)}%`}</span>
      <span
        className="medidor"
        role="meter"
        aria-label={rotulo}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={valor === null ? 0 : Math.round(valor)}
        aria-valuetext={valor === null ? 'sem leitura' : `${Math.round(valor)}% usado`}
      >
        <span data-passou={(valor !== null && valor >= 80) || undefined} style={{ transform: `scaleX(${(valor ?? 0) / 100})` }} />
      </span>
      {valor !== null && limite?.renovaEm && <small className="limite-renova">{renovacao(limite.renovaEm)}</small>}
    </span>
  )
}

interface UsoDaIaProps {
  contas: UsoDaConta[]
  onAbrir: () => void
}

/** Na barra lateral: quanto da conta do Claude já foi, na leitura mais recente. */
export function UsoDaIa({ contas, onAbrir }: UsoDaIaProps): React.JSX.Element {
  const conta = contas[0]
  return (
    <button
      type="button"
      className="sidebar-uso mv-rise mv-d8"
      onClick={onAbrir}
      title={
        conta
          ? 'Uso da conta inteira, segundo o próprio Claude Code. Ver todas as contas na Home'
          : 'O Claude Code informa o uso depois da primeira resposta, nos planos com limite'
      }
    >
      <span className="sidebar-uso-topo">
        <span>Uso da IA{contas.length > 1 ? ` · ${conta.perfil}` : ''}</span>
        {conta && <small>{quando(conta.em)}</small>}
      </span>
      {conta ? (
        <>
          <MedidorLimite rotulo="5 horas" limite={conta.limite5h} />
          <MedidorLimite rotulo="Semana" limite={conta.limite7d} />
        </>
      ) : (
        <small className="sidebar-uso-vazio">Aparece depois da primeira resposta do Claude Code.</small>
      )}
    </button>
  )
}
