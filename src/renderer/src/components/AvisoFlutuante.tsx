import { useEffect, useState } from 'react'
import type { AvisoNaTela } from '../../../shared/api'
import { aplicarTemaNaPagina } from '../preferencias'
import icone from '../../../../resources/icon.png'

/** Dois toques curtos e baixos, feitos na hora (sem arquivo de som). */
function tocarSom(): void {
  try {
    const audio = new AudioContext()
    const agora = audio.currentTime
    ;[880, 1320].forEach((frequencia, i) => {
      const osc = audio.createOscillator()
      const volume = audio.createGain()
      osc.type = 'sine'
      osc.frequency.value = frequencia
      const inicio = agora + i * 0.11
      volume.gain.setValueAtTime(0, inicio)
      volume.gain.linearRampToValueAtTime(0.07, inicio + 0.015)
      volume.gain.exponentialRampToValueAtTime(0.0001, inicio + 0.18)
      osc.connect(volume).connect(audio.destination)
      osc.start(inicio)
      osc.stop(inicio + 0.2)
    })
    window.setTimeout(() => void audio.close(), 600)
  } catch {
    // Sem saída de áudio: o aviso aparece mesmo assim.
  }
}

/** O pop-up no canto da tela: ícone, título, uma linha e o projeto. */
export function AvisoFlutuante(): React.JSX.Element | null {
  const [aviso, setAviso] = useState<AvisoNaTela | null>(null)
  // Muda a cada aviso: a key reinicia a animação de entrada.
  const [vez, setVez] = useState(0)

  useEffect(() => {
    return window.bigornaAviso?.aoMostrar((novo) => {
      // O tema pode ter mudado desde o último aviso.
      aplicarTemaNaPagina()
      setAviso(novo)
      setVez((v) => v + 1)
      if (novo.som) tocarSom()
    })
  }, [])

  if (!aviso) return null
  const agir = window.bigornaAviso?.agir ?? (() => undefined)

  return (
    <div
      key={vez}
      className="aviso-flutuante"
      data-tipo={aviso.tipo}
      role="status"
      onMouseEnter={() => agir('segurar')}
      onMouseLeave={() => agir('soltar')}
    >
      <button type="button" className="aviso-corpo" onClick={() => agir('abrir')} title="Abrir na Bigorna">
        <img src={icone} alt="" className="aviso-icone" />
        <span className="aviso-textos">
          <strong>{aviso.titulo}</strong>
          <span className="aviso-linha">{aviso.linha}</span>
          {aviso.projeto && <span className="aviso-projeto">{aviso.projeto}</span>}
        </span>
      </button>
      <div className="aviso-lado">
        <button type="button" className="aviso-fechar" onClick={() => agir('fechar')} aria-label="Fechar aviso">
          ×
        </button>
        {aviso.revisao && (
          <button type="button" className="aviso-acao" onClick={() => agir('revisao')}>
            Abrir revisão
          </button>
        )}
      </div>
    </div>
  )
}
