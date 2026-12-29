import type { EstadoConta } from '../../../shared/api'

interface EntrarComGitHubProps {
  conta: EstadoConta
  /** Botão ao lado do principal (o "Agora não" das boas-vindas). */
  children?: React.ReactNode
}

/** O login em si: o GitHub abre no navegador do sistema e a Bigorna espera a volta. */
export function EntrarComGitHub({ conta, children }: EntrarComGitHubProps): React.JSX.Element {
  return (
    <>
      {conta.erro && (
        <p className="aviso" role="alert">
          {conta.erro}
        </p>
      )}
      {conta.fase === 'entrando' ? (
        <div className="form-ranking-acoes" role="status">
          <span>Termine o login no navegador que abriu…</span>
          <button type="button" className="botao-contorno" onClick={() => void window.bigorna.conta.cancelar()}>
            Cancelar
          </button>
        </div>
      ) : (
        <div className="form-ranking-acoes">
          <button type="button" className="botao-forja" onClick={() => void window.bigorna.conta.entrar()}>
            Entrar com GitHub
          </button>
          {children}
        </div>
      )}
    </>
  )
}
