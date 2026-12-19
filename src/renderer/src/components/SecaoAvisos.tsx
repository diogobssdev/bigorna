import { useEffect, useState } from 'react'
import { ROTULO_TIPO_AVISO, TIPOS_AVISO, type ConfigAvisos } from '../../../shared/notificacoes'
import { salvarPreferencias, usePreferencias } from '../preferencias'

/** Amanhã às 8 h: "até amanhã" acorda com o dia de trabalho, não à meia-noite. */
function amanhaCedo(agora: Date): number {
  const dia = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate() + 1, 8)
  return dia.getTime()
}

const SILENCIOS: { rotulo: string; ate: (agora: Date) => number }[] = [
  { rotulo: '30 min', ate: (agora) => agora.getTime() + 30 * 60_000 },
  { rotulo: '1 hora', ate: (agora) => agora.getTime() + 60 * 60_000 },
  { rotulo: 'Até amanhã', ate: amanhaCedo }
]

function horario(ms: number): string {
  const data = new Date(ms)
  const hoje = new Date()
  const hora = data.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
  return data.toDateString() === hoje.toDateString() ? hora : `amanhã às ${hora}`
}

/** Notificações: tipos, onde aparecem, som, silenciar e modo foco. */
export function SecaoAvisos(): React.JSX.Element {
  const { avisos } = usePreferencias()
  const mudar = (mudanca: Partial<ConfigAvisos>): void => salvarPreferencias({ avisos: { ...avisos, ...mudanca } })
  // Relógio de minuto: o "silenciado até" some sozinho quando vence.
  const [agora, setAgora] = useState(() => Date.now())
  useEffect(() => {
    const tempo = window.setInterval(() => setAgora(Date.now()), 30_000)
    return () => window.clearInterval(tempo)
  }, [])
  const silenciado = avisos.silenciadoAte > agora

  return (
    <article className="painel config-secao">
      <header className="painel-cabecalho">
        <h3>Notificações</h3>
      </header>
      <p className="config-texto">
        Avisos para quando você está em outra janela ou em outra aba. O texto diz só o que aconteceu, o card e o projeto:
        nunca código nem o que a IA escreveu.
      </p>
      <div className="config-preferencias">
        {TIPOS_AVISO.map((tipo) => (
          <label key={tipo} className="config-marcar">
            <input
              type="checkbox"
              checked={avisos.tipos[tipo]}
              onChange={(e) => mudar({ tipos: { ...avisos.tipos, [tipo]: e.target.checked } })}
            />
            <span>{ROTULO_TIPO_AVISO[tipo]}</span>
          </label>
        ))}
      </div>
      <div className="config-preferencias">
        <label className="config-marcar">
          <input type="checkbox" checked={avisos.nativo} onChange={(e) => mudar({ nativo: e.target.checked })} />
          <span>Notificação do Windows</span>
        </label>
        <label className="config-marcar">
          <input type="checkbox" checked={avisos.flutuante} onChange={(e) => mudar({ flutuante: e.target.checked })} />
          <span>Pop-up da Bigorna no canto da tela</span>
        </label>
        <label className="config-marcar">
          <input type="checkbox" checked={avisos.som} onChange={(e) => mudar({ som: e.target.checked })} />
          <span>Som curto</span>
        </label>
        <label className="config-marcar">
          <input
            type="checkbox"
            checked={avisos.silenciarNoFoco}
            onChange={(e) => mudar({ silenciarNoFoco: e.target.checked })}
          />
          <span>Silenciar durante o modo foco</span>
        </label>
      </div>
      <div className="config-silenciar">
        {silenciado ? (
          <>
            <span>Silenciado até {horario(avisos.silenciadoAte)}.</span>
            <button type="button" className="botao" onClick={() => mudar({ silenciadoAte: 0 })}>
              Voltar a avisar
            </button>
          </>
        ) : (
          <>
            <span>Silenciar:</span>
            {SILENCIOS.map((s) => (
              <button key={s.rotulo} type="button" className="botao" onClick={() => mudar({ silenciadoAte: s.ate(new Date()) })}>
                {s.rotulo}
              </button>
            ))}
          </>
        )}
      </div>
      <p className="dica">
        No Não Perturbe do Windows, a notificação vai direto para a central e o pop-up não aparece. Com a Bigorna na frente
        e o terminal da tarefa na tela, nada é avisado.
      </p>
    </article>
  )
}
