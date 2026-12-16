import { useState } from 'react'
import { DURACOES_SPRINT, LIMITES_SPRINT, type NovoSprint as DadosNovoSprint } from '../../../shared/api'
import { mensagemDeErro } from '../dados'
import { Icon } from './Icon'

interface NovoSprintProps {
  onCriar: (novo: DadosNovoSprint) => Promise<void>
  destacar: boolean
}

/** Começa um sprint hoje; o anterior termina ontem. */
export function NovoSprint({ onCriar, destacar }: NovoSprintProps): React.JSX.Element {
  const [aberto, setAberto] = useState(false)
  const [nome, setNome] = useState('')
  const [duracaoDias, setDuracaoDias] = useState<number>(14)
  const [erro, setErro] = useState<string | null>(null)
  const [salvando, setSalvando] = useState(false)

  if (!aberto) {
    return (
      <button type="button" className={destacar ? 'botao botao-brasa' : 'botao'} onClick={() => setAberto(true)}>
        <Icon nome="play" tamanho={14} /> Novo sprint
      </button>
    )
  }

  const criar = (evento: React.FormEvent): void => {
    evento.preventDefault()
    setSalvando(true)
    setErro(null)
    onCriar({ nome, duracaoDias })
      .then(() => {
        setAberto(false)
        setNome('')
      })
      .catch((e: unknown) => setErro(mensagemDeErro(e)))
      .finally(() => setSalvando(false))
  }

  return (
    <form className="novo-sprint" onSubmit={criar}>
      <input
        className="campo"
        value={nome}
        onChange={(e) => setNome(e.target.value)}
        maxLength={LIMITES_SPRINT.nome}
        placeholder="Nome (opcional)"
        aria-label="Nome do sprint"
        autoFocus
      />
      <select value={duracaoDias} onChange={(e) => setDuracaoDias(Number(e.target.value))} aria-label="Duração do sprint">
        {DURACOES_SPRINT.map((d) => (
          <option key={d} value={d}>
            {d / 7} {d === 7 ? 'semana' : 'semanas'}
          </option>
        ))}
      </select>
      <button type="submit" className="botao botao-brasa" disabled={salvando}>
        Começar hoje
      </button>
      <button type="button" className="botao botao-fantasma" onClick={() => setAberto(false)}>
        Cancelar
      </button>
      {erro && (
        <p className="aviso" role="alert">
          {erro}
        </p>
      )}
    </form>
  )
}
