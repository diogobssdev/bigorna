import { useState } from 'react'
import { LIMITES_CONTA } from '../../../shared/api'
import { mensagemDeErro } from '../dados'

interface FormRankingProps {
  /** Nome atual da conta, para começar preenchido. */
  nome: string | null
  confirmar: string
  onSalvo: () => void
  /** Segunda ação (usar sem aparecer, cancelar). */
  outra: { rotulo: string; aoClicar: () => void }
}

/** Escolher o nome e entrar no ranking: é aqui que a pessoa aceita aparecer. */
export function FormRanking({ nome, confirmar, onSalvo, outra }: FormRankingProps): React.JSX.Element {
  // null = ainda não mexeu: segue o nome da conta, que pode chegar depois do formulário.
  const [digitado, setDigitado] = useState<string | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [salvando, setSalvando] = useState(false)
  const valor = digitado ?? nome ?? ''

  const salvar = (evento: React.FormEvent): void => {
    evento.preventDefault()
    setSalvando(true)
    setErro(null)
    window.bigorna.conta
      .salvarPerfil(valor, true)
      .then(onSalvo)
      .catch((e: unknown) => setErro(mensagemDeErro(e)))
      .finally(() => setSalvando(false))
  }

  return (
    <form className="form-ranking" onSubmit={salvar}>
      <label htmlFor="nome-ranking">Seu nome no ranking</label>
      <input
        id="nome-ranking"
        className="campo"
        value={valor}
        minLength={LIMITES_CONTA.nomeMin}
        maxLength={LIMITES_CONTA.nomeMax}
        required
        autoFocus
        onChange={(e) => setDigitado(e.target.value)}
      />
      <small>Quem tem conta na Bigorna vê este nome, seu XP e quantos cards você forjou. Títulos, projetos e código não saem da sua máquina.</small>
      {erro && (
        <p className="aviso" role="alert">
          {erro}
        </p>
      )}
      <div className="form-ranking-acoes">
        <button type="submit" className="botao-forja" disabled={salvando}>
          {salvando ? 'Um instante…' : confirmar}
        </button>
        <button type="button" className="botao-contorno" onClick={outra.aoClicar} disabled={salvando}>
          {outra.rotulo}
        </button>
      </div>
    </form>
  )
}
