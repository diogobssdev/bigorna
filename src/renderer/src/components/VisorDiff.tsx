import { ladoALado, type ArquivoDiff, type LinhaDiff } from '../../../shared/diff'

export type ModoDiff = 'unificado' | 'lado'

interface VisorDiffProps {
  arquivo: ArquivoDiff
  modo: ModoDiff
}

const SINAL: Record<LinhaDiff['tipo'], string> = { entrou: '+', saiu: '−', contexto: ' ' }

/** Diff de um arquivo: verde para o que entrou, vermelho para o que saiu (e o sinal, para quem não distingue as cores). */
export function VisorDiff({ arquivo, modo }: VisorDiffProps): React.JSX.Element {
  if (arquivo.binario) return <p className="diff-aviso">Arquivo binário: o conteúdo não aparece aqui.</p>
  if (arquivo.trechos.length === 0) {
    return (
      <p className="diff-aviso">
        {arquivo.cortado
          ? 'A tarefa mudou coisa demais para mostrar o conteúdo. Você ainda pode aprovar ou desfazer este arquivo.'
          : arquivo.estado === 'renomeado'
            ? 'Só o nome mudou.'
            : 'Sem linhas de texto para mostrar (arquivo vazio ou só mudança de permissão).'}
      </p>
    )
  }

  return (
    <div className="diff" data-modo={modo}>
      {arquivo.trechos.map((trecho, i) => (
        <section key={`${i}-${trecho.cabecalho}`} className="diff-trecho" aria-label={`Trecho ${i + 1}`}>
          <p className="diff-cabecalho">{trecho.cabecalho}</p>
          {modo === 'unificado' ? (
            <table className="diff-tabela">
              <tbody>
                {trecho.linhas.map((l, j) => (
                  <tr key={j} data-tipo={l.tipo}>
                    <td className="diff-numero">{l.antes ?? ''}</td>
                    <td className="diff-numero">{l.depois ?? ''}</td>
                    <td className="diff-sinal" aria-hidden="true">
                      {SINAL[l.tipo]}
                    </td>
                    <td className="diff-codigo">
                      {l.tipo !== 'contexto' && <span className="sr-only">{l.tipo === 'entrou' ? 'entrou: ' : 'saiu: '}</span>}
                      {l.texto}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <table className="diff-tabela diff-tabela-lado">
              <tbody>
                {ladoALado(trecho).map((par, j) => (
                  <tr key={j}>
                    <td className="diff-numero">{par.esquerda?.antes ?? ''}</td>
                    <td className="diff-codigo" data-tipo={par.esquerda?.tipo ?? 'vazio'}>
                      {par.esquerda?.tipo === 'saiu' && <span className="sr-only">saiu: </span>}
                      {par.esquerda?.texto ?? ''}
                    </td>
                    <td className="diff-numero">{par.direita?.depois ?? ''}</td>
                    <td className="diff-codigo" data-tipo={par.direita?.tipo ?? 'vazio'}>
                      {par.direita?.tipo === 'entrou' && <span className="sr-only">entrou: </span>}
                      {par.direita?.texto ?? ''}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      ))}
      {arquivo.cortado && <p className="diff-aviso">O arquivo continua, mas o resto não cabe aqui. As contagens contam tudo.</p>}
    </div>
  )
}
