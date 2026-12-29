import type { EstadoConta } from '../../../shared/api'
import { EntrarComGitHub } from '../components/EntrarComGitHub'
import { FormRanking } from '../components/FormRanking'
import { Logo } from '../components/Logo'

/**
 * Primeira abertura de quem nunca usou a Bigorna: criar conta, entrar ou
 * seguir sem conta. Quem já usava não passa por aqui.
 */
export function BoasVindas({ conta }: { conta: EstadoConta }): React.JSX.Element {
  const concluir = (): void => void window.bigorna.conta.concluirBoasVindas()
  return (
    <main className="boas-vindas">
      <div className="boas-vindas-caixa mv-rise">
        <Logo size={56} />
        {conta.fase === 'dentro' ? (
          <>
            <h1 className="hero-titulo">Como quer ser chamado?</h1>
            <FormRanking
              nome={conta.nome}
              confirmar="Entrar no ranking"
              onSalvo={concluir}
              outra={{ rotulo: 'Usar sem aparecer', aoClicar: concluir }}
            />
          </>
        ) : (
          <>
            <h1 className="hero-titulo">Bem-vindo à oficina</h1>
            <p>
              Crie sua conta para entrar no ranking global. Se você já tem uma, é o mesmo botão. Cards, projetos e conversas ficam só nesta
              máquina.
            </p>
            <EntrarComGitHub conta={conta}>
              <button type="button" className="botao-contorno" onClick={concluir}>
                Agora não
              </button>
            </EntrarComGitHub>
            <small>Dá para entrar depois, em Evolução → Ranking, sem perder nada do que você fizer até lá.</small>
          </>
        )}
      </div>
    </main>
  )
}
