import { useEffect, useState } from 'react'
import { Icon } from './Icon'

export type FaseFoco = 'foco' | 'pausa'

export interface EstadoFoco {
  fase: FaseFoco
  /** Instante (ms) em que a fase termina. */
  fimEm: number
  /** Blocos de foco já terminados nesta sessão. */
  blocos: number
  /** Minutos de cada fase, fixados ao ligar o foco (vêm das Configurações). */
  duracoes: Record<FaseFoco, number>
}

export function iniciarFoco(duracoes: Record<FaseFoco, number>): EstadoFoco {
  return { fase: 'foco', fimEm: Date.now() + duracoes.foco * 60_000, blocos: 0, duracoes }
}

/** Próxima fase do pomodoro: foco vira pausa e pausa vira foco. */
export function proximaFase(estado: EstadoFoco): EstadoFoco {
  const fase: FaseFoco = estado.fase === 'foco' ? 'pausa' : 'foco'
  return {
    fase,
    fimEm: Date.now() + estado.duracoes[fase] * 60_000,
    blocos: estado.fase === 'foco' ? estado.blocos + 1 : estado.blocos,
    duracoes: estado.duracoes
  }
}

function relogio(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000))
  const minutos = Math.floor(total / 60)
  const segundos = total % 60
  return `${String(minutos).padStart(2, '0')}:${String(segundos).padStart(2, '0')}`
}

function avisar(titulo: string, corpo: string): void {
  try {
    // Notificação nativa do Windows; o Electron não pede permissão para o app.
    new Notification(titulo, { body: corpo, silent: false })
  } catch {
    // Sem notificação, a barra ainda mostra a troca de fase.
  }
}

interface ModoFocoProps {
  estado: EstadoFoco
  onMudar: (estado: EstadoFoco) => void
  onSair: () => void
}

/** Barra do modo foco: some com a navegação e deixa só o trabalho e o tempo. */
export function ModoFoco({ estado, onMudar, onSair }: ModoFocoProps): React.JSX.Element {
  const [agora, setAgora] = useState(() => Date.now())

  useEffect(() => {
    const id = window.setInterval(() => setAgora(Date.now()), 1000)
    return () => window.clearInterval(id)
  }, [])

  useEffect(() => {
    if (agora < estado.fimEm) return
    const proxima = proximaFase(estado)
    if (proxima.fase === 'pausa') avisar('Hora da pausa', `Bloco ${proxima.blocos} forjado. Levante, beba água, ${estado.duracoes.pausa} minutos.`)
    else avisar('De volta à bigorna', `Mais ${estado.duracoes.foco} minutos de foco.`)
    onMudar(proxima)
  }, [agora, estado, onMudar])

  const restante = estado.fimEm - agora
  const duracao = estado.duracoes[estado.fase] * 60_000
  const feito = Math.min(1, Math.max(0, 1 - restante / duracao))

  return (
    <div className="modo-foco" data-fase={estado.fase} role="timer" aria-label={estado.fase === 'foco' ? 'Tempo de foco' : 'Tempo de pausa'}>
      <span className="modo-foco-fase">{estado.fase === 'foco' ? 'Foco' : 'Pausa'}</span>
      <span className="modo-foco-tempo numero">{relogio(restante)}</span>
      <div className="medidor" aria-hidden="true">
        <span style={{ transform: `scaleX(${feito})` }} />
      </div>
      {estado.blocos > 0 && (
        <span className="dica numero" title="Blocos de foco terminados">
          {estado.blocos} {estado.blocos === 1 ? 'bloco' : 'blocos'}
        </span>
      )}
      <button
        type="button"
        className="icone-botao"
        title={estado.fase === 'foco' ? 'Pular para a pausa' : 'Voltar ao foco agora'}
        onClick={() => onMudar(proximaFase(estado))}
      >
        <Icon nome="play" tamanho={14} />
      </button>
      <button type="button" className="icone-botao" title="Sair do modo foco (Ctrl+Shift+F)" onClick={onSair}>
        <Icon nome="fechar" tamanho={14} />
      </button>
    </div>
  )
}
