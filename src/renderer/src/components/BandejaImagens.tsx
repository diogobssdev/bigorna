import type { ImagemNoTerminal } from '../../../shared/api'
import { adaptadorPara } from '../../../shared/clisImagem'
import { Icon } from './Icon'

interface BandejaImagensProps {
  imagens: ImagemNoTerminal[]
  recado: string | null
  onInserir: () => void
  onRemover: (caminho: string) => void
  onDescartarTudo: () => void
}

/**
 * Prints colados ou soltos esperando para entrar no prompt: a pessoa vê o
 * que vai mandar antes de mandar. Enter insere, Esc descarta.
 */
export function BandejaImagens({ imagens, recado, onInserir, onRemover, onDescartarTudo }: BandejaImagensProps): React.JSX.Element | null {
  if (imagens.length === 0 && !recado) return null
  const adaptador = adaptadorPara(imagens.at(-1)?.cli ?? null)
  const documentado = adaptador.entrega === 'caminho'

  return (
    <div className="bandeja-imagens" role="region" aria-label="Imagens para mandar à IA">
      {imagens.length > 0 && (
        <ul>
          {imagens.map((imagem) => {
            const nome = imagem.caminho.split(/[\\/]/).at(-1) ?? imagem.caminho
            return (
              <li key={imagem.caminho} className="bandeja-item">
                <img src={imagem.miniatura} alt={`Prévia de ${nome}`} />
                <span className="bandeja-legenda numero" title={imagem.caminho}>
                  {imagem.largura}×{imagem.altura}
                </span>
                <button
                  type="button"
                  className="icone-botao bandeja-remover"
                  onClick={() => onRemover(imagem.caminho)}
                  aria-label={`Remover ${nome}`}
                  title={imagem.temporario ? 'Remover (apaga o print)' : 'Remover (o arquivo continua onde estava)'}
                >
                  <Icon nome="fechar" tamanho={12} />
                </button>
              </li>
            )
          })}
        </ul>
      )}
      <div className="bandeja-texto">
        {recado ? (
          <p role="alert">{recado}</p>
        ) : (
          <p>
            {documentado ? (
              <>
                <kbd>Enter</kbd> põe {imagens.length === 1 ? 'a imagem' : `as ${imagens.length} imagens`} no pedido do {adaptador.nome} ·{' '}
                <kbd>Esc</kbd> descarta
              </>
            ) : (
              adaptador.aviso
            )}
          </p>
        )}
        {documentado && adaptador.aviso && !recado && <p className="bandeja-aviso">{adaptador.aviso}</p>}
        {imagens.length === 0 && (
          <div className="bandeja-acoes">
            <button type="button" className="botao botao-fantasma" onClick={onDescartarTudo}>
              Fechar
            </button>
          </div>
        )}
        {imagens.length > 0 && (
          <div className="bandeja-acoes">
            <button type="button" className="botao botao-fantasma" onClick={onDescartarTudo}>
              Descartar
            </button>
            <button type="button" className={documentado ? 'botao botao-brasa' : 'botao'} onClick={onInserir}>
              {documentado ? 'Pôr no pedido' : 'Colar o caminho mesmo assim'}
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
