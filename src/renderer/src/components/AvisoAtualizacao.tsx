import { useState } from 'react'
import { mensagemDeErro, useSessoesIa } from '../dados'
import { Icon } from './Icon'

interface AvisoAtualizacaoProps {
  versao: string
  onDepois: () => void
}

/**
 * Versão nova já baixada e conferida: um clique reinicia o app nela.
 * Fica na mesma pilha dos avisos dos bots, para um não cobrir o outro.
 */
export function AvisoAtualizacao({ versao, onDepois }: AvisoAtualizacaoProps): React.JSX.Element {
  const sessoes = useSessoesIa()
  const [reiniciando, setReiniciando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const trabalhando = sessoes.filter((s) => s.estado === 'trabalhando').length

  const instalar = (): void => {
    setErro(null)
    setReiniciando(true)
    window.bigorna.atualizacao.instalar().catch((e: unknown) => {
      setReiniciando(false)
      setErro(mensagemDeErro(e))
    })
  }

  return (
    <div className="aviso-automacao" role="alertdialog" aria-label={`Bigorna ${versao} pronta`}>
      <Icon nome="baixar" tamanho={16} />
      <div className="aviso-automacao-texto">
        <strong>Bigorna {versao} está pronta</strong>
        <span>
          {trabalhando > 0
            ? `O Claude está trabalhando em ${trabalhando === 1 ? 'uma aba' : `${trabalhando} abas`}: reiniciar agora fecha os terminais.`
            : 'Reiniciar agora fecha os terminais abertos.'}
        </span>
        <small>{erro ?? 'Se deixar para depois, ela entra sozinha quando você fechar o app.'}</small>
      </div>
      <div className="aviso-automacao-acoes">
        <button type="button" className="botao botao-brasa" onClick={instalar} disabled={reiniciando}>
          {reiniciando ? 'Reiniciando…' : 'Atualizar'}
        </button>
        <button type="button" className="botao botao-fantasma" onClick={onDepois} disabled={reiniciando}>
          Depois
        </button>
      </div>
    </div>
  )
}
