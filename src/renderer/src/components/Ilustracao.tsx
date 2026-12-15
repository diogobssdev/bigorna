import bigornaBrasa from '../assets/ilustracoes/bigorna-brasa.png'
import bigornaFaisca from '../assets/ilustracoes/bigorna-faisca.png'
import engrenagens from '../assets/ilustracoes/engrenagens.png'
import escada from '../assets/ilustracoes/escada.png'
import forja from '../assets/ilustracoes/forja.png'
import livro from '../assets/ilustracoes/livro.png'

const ILUSTRACOES = {
  'bigorna-brasa': bigornaBrasa,
  'bigorna-faisca': bigornaFaisca,
  engrenagens,
  escada,
  forja,
  livro
} as const

export type NomeIlustracao = keyof typeof ILUSTRACOES

interface IlustracaoProps {
  nome: NomeIlustracao
  /** Pequena cabe dentro de um painel; grande ocupa o centro de uma tela vazia. */
  tamanho?: 'pequena' | 'grande'
}

/** Desenho de traço para estados vazios. Decorativo: o texto ao lado diz o que falta. */
export function Ilustracao({ nome, tamanho = 'pequena' }: IlustracaoProps): React.JSX.Element {
  return (
    <img
      className="ilustracao"
      data-tamanho={tamanho}
      src={ILUSTRACOES[nome]}
      alt=""
      aria-hidden="true"
      draggable={false}
    />
  )
}
