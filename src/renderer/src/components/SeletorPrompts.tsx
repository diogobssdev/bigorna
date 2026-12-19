import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { LIMITES_PROMPT, buscarPrompts, extrairVariaveis, preencher, rotuloDaVariavel, type Prompt } from '../../../shared/prompts'
import { RECADO_COLAGEM, colarNoTerminal } from '../terminais'
import { Icon } from './Icon'

interface SeletorPromptsProps {
  /** Aba que recebe o texto (id da sessão do main). */
  terminalId: number
  prompts: Prompt[]
  /** Aberto por atalho: pula a lista e vai direto às variáveis. */
  inicial: Prompt | null
  onFechar: () => void
  onGerenciar: () => void
}

type Envio = 'enviar' | 'colar'

/**
 * Biblioteca no terminal: busca, escolhe, preenche as variáveis e cola na
 * IA da aba. A barra fica com as CLIs; isto abre por Ctrl+Shift+Espaço.
 */
export function SeletorPrompts({ terminalId, prompts, inicial, onFechar, onGerenciar }: SeletorPromptsProps): React.JSX.Element {
  const [busca, setBusca] = useState('')
  const [indice, setIndice] = useState(0)
  const [escolhido, setEscolhido] = useState<Prompt | null>(inicial)
  const [valores, setValores] = useState<Record<string, string>>({})
  const [erro, setErro] = useState<string | null>(null)
  const [copiado, setCopiado] = useState(false)
  const listaRef = useRef<HTMLUListElement>(null)

  const achados = useMemo(() => buscarPrompts(prompts, busca), [prompts, busca])
  const variaveis = useMemo(() => (escolhido ? extrairVariaveis(escolhido.texto) : []), [escolhido])
  const textoFinal = escolhido ? preencher(escolhido.texto, valores) : ''

  useEffect(() => setIndice(0), [busca])
  useEffect(() => {
    listaRef.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' })
  }, [indice])

  const mandar = (texto: string, envio: Envio): void => {
    const colou = colarNoTerminal(terminalId, texto, envio === 'enviar')
    if (colou === 'ok') onFechar()
    else setErro(RECADO_COLAGEM[colou])
  }

  const escolher = (prompt: Prompt | undefined, envio: Envio): void => {
    if (!prompt) return
    setErro(null)
    if (extrairVariaveis(prompt.texto).length > 0) {
      setValores({})
      setEscolhido(prompt)
      return
    }
    mandar(prompt.texto, envio)
  }

  const copiar = (): void => {
    void navigator.clipboard.writeText(textoFinal || (achados[indice]?.texto ?? '')).then(() => setCopiado(true))
  }

  const faltando = variaveis.filter((v) => !valores[v]?.trim())

  return createPortal(
    <div className="paleta-fundo" data-sobrepoe onMouseDown={(e) => e.target === e.currentTarget && onFechar()}>
      <div
        className="paleta-caixa seletor-prompts"
        role="dialog"
        aria-modal="true"
        aria-label="Biblioteca de prompts"
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.preventDefault()
            e.stopPropagation()
            if (escolhido && !inicial) setEscolhido(null)
            else onFechar()
          }
        }}
      >
        {!escolhido ? (
          <>
            <div className="paleta-busca">
              <Icon nome="prompt" tamanho={16} />
              <input
                autoFocus
                value={busca}
                placeholder="Buscar prompt por nome, tag ou texto"
                aria-label="Buscar prompt"
                aria-controls="seletor-prompts-lista"
                aria-activedescendant={achados[indice] ? `prompt-${achados[indice].id}` : undefined}
                onChange={(e) => setBusca(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowDown') {
                    e.preventDefault()
                    setIndice((i) => Math.min(i + 1, achados.length - 1))
                  } else if (e.key === 'ArrowUp') {
                    e.preventDefault()
                    setIndice((i) => Math.max(i - 1, 0))
                  } else if (e.key === 'Enter') {
                    e.preventDefault()
                    escolher(achados[indice], e.shiftKey ? 'colar' : 'enviar')
                  }
                }}
              />
              <kbd>Esc</kbd>
            </div>
            {erro && <AvisoColagem erro={erro} copiado={copiado} onCopiar={copiar} />}
            <ul className="paleta-lista" id="seletor-prompts-lista" role="listbox" ref={listaRef}>
              {achados.map((p, i) => (
                <li
                  key={p.id}
                  id={`prompt-${p.id}`}
                  role="option"
                  aria-selected={i === indice}
                  onMouseMove={() => setIndice(i)}
                  onClick={(e) => escolher(p, e.shiftKey ? 'colar' : 'enviar')}
                >
                  <Icon nome={p.projetoId ? 'pasta' : 'prompt'} tamanho={16} />
                  <span className="seletor-prompt-texto">
                    <span className="paleta-rotulo">{p.nome}</span>
                    {(p.descricao || p.tags.length > 0) && (
                      <small>
                        {p.descricao}
                        {p.tags.map((t) => (
                          <span key={t} className="seletor-tag">
                            #{t}
                          </span>
                        ))}
                      </small>
                    )}
                  </span>
                  {p.atalho && <kbd>{p.atalho}</kbd>}
                </li>
              ))}
              {achados.length === 0 && (
                <li className="paleta-nada">{prompts.length === 0 ? 'Nenhum prompt salvo ainda' : 'Nada encontrado'}</li>
              )}
            </ul>
            <footer className="seletor-rodape">
              <span>
                <kbd>Enter</kbd> envia · <kbd>Shift+Enter</kbd> só cola, para editar antes
              </span>
              <button type="button" className="botao botao-fantasma" onClick={onGerenciar}>
                Gerenciar prompts
              </button>
            </footer>
          </>
        ) : (
          <form
            className="seletor-variaveis"
            onSubmit={(e) => {
              e.preventDefault()
              if (faltando.length === 0) mandar(textoFinal, 'enviar')
            }}
          >
            <header>
              <h2>{escolhido.nome}</h2>
              {escolhido.descricao && <p>{escolhido.descricao}</p>}
            </header>
            {variaveis.map((nome, i) => (
              <label key={nome} className="prompt-campo">
                <span>{rotuloDaVariavel(nome)}</span>
                <textarea
                  className="campo-texto"
                  rows={/erro|log|sintoma|tarefa|codigo|código/i.test(nome) ? 4 : 1}
                  autoFocus={i === 0}
                  value={valores[nome] ?? ''}
                  maxLength={LIMITES_PROMPT.valorVariavel}
                  onChange={(e) => setValores((atuais) => ({ ...atuais, [nome]: e.target.value }))}
                  onKeyDown={(e) => {
                    // Enter envia; Shift+Enter quebra a linha (um erro colado costuma ter várias).
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault()
                      e.currentTarget.form?.requestSubmit()
                    }
                  }}
                />
              </label>
            ))}
            <details className="seletor-previa">
              <summary>Ver o texto que vai</summary>
              <pre>{textoFinal}</pre>
            </details>
            {erro && <AvisoColagem erro={erro} copiado={copiado} onCopiar={copiar} />}
            <div className="seletor-acoes">
              {!inicial && (
                <button type="button" className="botao botao-fantasma" onClick={() => setEscolhido(null)}>
                  Voltar
                </button>
              )}
              <button type="button" className="botao" disabled={faltando.length > 0} onClick={() => mandar(textoFinal, 'colar')}>
                Só colar
              </button>
              <button type="submit" className="botao botao-brasa" disabled={faltando.length > 0}>
                <Icon nome="play" tamanho={14} /> Enviar para a IA
              </button>
            </div>
          </form>
        )}
      </div>
    </div>,
    document.body
  )
}

function AvisoColagem({ erro, copiado, onCopiar }: { erro: string; copiado: boolean; onCopiar: () => void }): React.JSX.Element {
  return (
    <div className="aviso seletor-aviso" role="alert">
      <span>{erro}</span>
      <button type="button" className="botao" onClick={onCopiar}>
        <Icon nome={copiado ? 'check' : 'copiar'} tamanho={14} /> {copiado ? 'Copiado' : 'Copiar o texto'}
      </button>
    </div>
  )
}
