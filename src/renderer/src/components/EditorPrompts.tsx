import { useEffect, useMemo, useState } from 'react'
import type { Projeto } from '../../../shared/api'
import {
  ATALHO_BIBLIOTECA,
  LIMITES_PROMPT,
  atalhoDoEvento,
  buscarPrompts,
  extrairVariaveis,
  normalizarTags,
  type NovoPrompt,
  type Prompt
} from '../../../shared/prompts'
import { mensagemDeErro, usePrompts } from '../dados'
import { DialogoConfirmar } from './DialogoConfirmar'
import { Icon } from './Icon'

interface EditorPromptsProps {
  projeto: Projeto | null
}

interface Rascunho {
  id: string | null
  nome: string
  descricao: string
  atalho: string
  tags: string
  texto: string
  global: boolean
}

const VAZIO: Rascunho = { id: null, nome: '', descricao: '', atalho: '', tags: '', texto: '', global: true }

function paraRascunho(p: Prompt): Rascunho {
  return { id: p.id, nome: p.nome, descricao: p.descricao, atalho: p.atalho, tags: p.tags.join(', '), texto: p.texto, global: p.projetoId === null }
}

/** Biblioteca de prompts: os globais e os do projeto escolhido, com importar e exportar. */
export function EditorPrompts({ projeto }: EditorPromptsProps): React.JSX.Element {
  const prompts = usePrompts(projeto?.id ?? null)
  const [busca, setBusca] = useState('')
  const [rascunho, setRascunho] = useState<Rascunho | null>(null)
  const [marcados, setMarcados] = useState<Set<string>>(new Set())
  const [recado, setRecado] = useState<{ tipo: 'ok' | 'erro'; texto: string } | null>(null)
  const [dicaAtalho, setDicaAtalho] = useState<string | null>(null)
  const [apagar, setApagar] = useState<Prompt | null>(null)
  const [ocupado, setOcupado] = useState(false)

  const lista = useMemo(() => buscarPrompts(prompts ?? [], busca), [prompts, busca])
  const variaveis = useMemo(() => extrairVariaveis(rascunho?.texto ?? ''), [rascunho?.texto])

  // Ao trocar de projeto, o rascunho de um prompt daquele projeto deixa de fazer sentido.
  useEffect(() => {
    setRascunho(null)
    setMarcados(new Set())
  }, [projeto?.id])

  const agir = <T,>(trabalho: Promise<T>, aoTerminar: (r: T) => void): void => {
    setRecado(null)
    setOcupado(true)
    trabalho
      .then(aoTerminar)
      .catch((e: unknown) => setRecado({ tipo: 'erro', texto: mensagemDeErro(e) }))
      .finally(() => setOcupado(false))
  }

  const salvar = (evento: React.FormEvent<HTMLFormElement>): void => {
    evento.preventDefault()
    if (!rascunho) return
    const novo: NovoPrompt = {
      projetoId: rascunho.global || !projeto ? null : projeto.id,
      nome: rascunho.nome,
      descricao: rascunho.descricao,
      atalho: rascunho.atalho,
      tags: normalizarTags(rascunho.tags.split(',')),
      texto: rascunho.texto
    }
    const pedido = rascunho.id ? window.bigorna.prompts.editar(rascunho.id, novo) : window.bigorna.prompts.criar(novo)
    agir(pedido, (salvo) => {
      setRascunho(paraRascunho(salvo))
      setRecado({ tipo: 'ok', texto: `"${salvo.nome}" salvo` })
    })
  }

  const importar = (global: boolean): void => {
    agir(window.bigorna.prompts.importar(global || !projeto ? null : projeto.id), (r) => {
      if (!r) return
      const partes = [`${r.importados} ${r.importados === 1 ? 'prompt importado' : 'prompts importados'}`]
      if (r.repetidos) partes.push(`${r.repetidos} já existiam`)
      if (r.semAtalho) partes.push(`${r.semAtalho} sem atalho (a tecla já tinha dono)`)
      setRecado({ tipo: 'ok', texto: partes.join(' · ') })
    })
  }

  const exportar = (): void => {
    const ids = marcados.size ? [...marcados] : lista.map((p) => p.id)
    agir(window.bigorna.prompts.exportar(ids), (caminho) => {
      if (caminho) setRecado({ tipo: 'ok', texto: `${ids.length} ${ids.length === 1 ? 'prompt salvo' : 'prompts salvos'} em ${caminho}` })
    })
  }

  const restaurar = (): void => {
    agir(window.bigorna.prompts.restaurarIniciais(), (n) =>
      setRecado({ tipo: 'ok', texto: n ? `${n} ${n === 1 ? 'prompt do pacote inicial voltou' : 'prompts do pacote inicial voltaram'}` : 'O pacote inicial já está completo' })
    )
  }

  const confirmarApagar = (): void => {
    if (!apagar) return
    agir(window.bigorna.prompts.remover(apagar.id), () => {
      if (rascunho?.id === apagar.id) setRascunho(null)
      setApagar(null)
    })
  }

  const alternarMarcado = (id: string): void => {
    setMarcados((atuais) => {
      const novos = new Set(atuais)
      if (novos.has(id)) novos.delete(id)
      else novos.add(id)
      return novos
    })
  }

  const capturarAtalho = (evento: React.KeyboardEvent<HTMLInputElement>): void => {
    if (evento.key === 'Tab') return
    // A tecla é só deste campo: sem isso Ctrl+Shift+F ligaria o modo foco e Ctrl+1..9 trocariam de tela.
    evento.preventDefault()
    evento.stopPropagation()
    if (!rascunho) return
    if (evento.key === 'Backspace' || evento.key === 'Delete') {
      setRascunho({ ...rascunho, atalho: '' })
      setDicaAtalho(null)
      return
    }
    if (['Control', 'Shift', 'Alt', 'Meta'].includes(evento.key)) return
    const atalho = atalhoDoEvento(evento)
    if (atalho) {
      setRascunho({ ...rascunho, atalho })
      setDicaAtalho(null)
    } else {
      setDicaAtalho(
        evento.ctrlKey && evento.shiftKey
          ? 'Essa tecla já é do app ou do terminal (F, C, V e Espaço). Escolha outra.'
          : 'Segure Ctrl+Shift e aperte uma letra ou um número.'
      )
    }
  }

  return (
    <div className="editor-prompts">
      <section className="painel editor-prompts-lista" aria-label="Prompts salvos">
        <div className="editor-prompts-barra">
          <label className="editor-prompts-busca">
            <Icon nome="busca" tamanho={14} />
            <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar" aria-label="Buscar prompt" />
          </label>
          <button type="button" className="botao botao-brasa" onClick={() => setRascunho({ ...VAZIO, global: !projeto })}>
            <Icon nome="mais" tamanho={14} /> Novo
          </button>
        </div>
        <ul>
          {lista.map((p) => (
            <li key={p.id} data-atual={rascunho?.id === p.id || undefined}>
              <input type="checkbox" checked={marcados.has(p.id)} onChange={() => alternarMarcado(p.id)} aria-label={`Marcar ${p.nome} para exportar`} />
              <button type="button" className="editor-prompts-item" onClick={() => setRascunho(paraRascunho(p))}>
                <span className="editor-prompts-nome">{p.nome}</span>
                <span className="editor-prompts-meta">
                  <span className="chip">{p.projetoId ? (projeto?.nome ?? 'Projeto') : 'Global'}</span>
                  {p.atalho && <kbd>{p.atalho}</kbd>}
                </span>
              </button>
            </li>
          ))}
          {prompts && lista.length === 0 && <li className="editor-prompts-nada">{busca ? 'Nada encontrado' : 'Nenhum prompt ainda'}</li>}
        </ul>
        <div className="editor-prompts-arquivo">
          <button type="button" className="botao" onClick={() => importar(true)} disabled={ocupado} title="Os prompts do arquivo entram como globais">
            <Icon nome="baixar" tamanho={14} /> Importar
          </button>
          {projeto && (
            <button type="button" className="botao" onClick={() => importar(false)} disabled={ocupado} title={`Os prompts do arquivo entram só em ${projeto.nome}`}>
              Importar em {projeto.nome}
            </button>
          )}
          <button type="button" className="botao" onClick={exportar} disabled={ocupado || lista.length === 0}>
            <Icon nome="arquivo" tamanho={14} /> Exportar {marcados.size ? `${marcados.size} marcados` : 'todos'}
          </button>
          <button type="button" className="botao botao-fantasma" onClick={restaurar} disabled={ocupado}>
            Restaurar pacote inicial
          </button>
        </div>
      </section>

      <section className="painel editor-prompts-form" aria-label="Prompt">
        {recado && (
          <p className={recado.tipo === 'erro' ? 'aviso' : 'dica'} role={recado.tipo === 'erro' ? 'alert' : 'status'}>
            {recado.texto}
          </p>
        )}
        {!rascunho ? (
          <div className="editor-prompts-explica">
            <Icon nome="prompt" tamanho={24} />
            <p>
              No Terminal, <kbd>{ATALHO_BIBLIOTECA.replace('Space', 'Espaço')}</kbd> abre a biblioteca na aba ativa e o atalho de cada prompt
              manda ele direto. A barra <kbd>/</kbd> continua com os comandos da CLI.
            </p>
            <p>
              Escreva <code>{'{{arquivo}}'}</code> ou <code>{'{{erro}}'}</code> no texto e a Bigorna pergunta o valor antes de enviar.
            </p>
          </div>
        ) : (
          <form onSubmit={salvar}>
            <label className="prompt-campo">
              <span>Nome</span>
              <input
                className="campo-texto"
                value={rascunho.nome}
                maxLength={LIMITES_PROMPT.nome}
                onChange={(e) => setRascunho({ ...rascunho, nome: e.target.value })}
                required
                autoFocus={!rascunho.id}
              />
            </label>
            <label className="prompt-campo">
              <span>Descrição</span>
              <input
                className="campo-texto"
                value={rascunho.descricao}
                maxLength={LIMITES_PROMPT.descricao}
                onChange={(e) => setRascunho({ ...rascunho, descricao: e.target.value })}
              />
            </label>
            <div className="editor-prompts-linha">
              <label className="prompt-campo">
                <span>Vale em</span>
                <select
                  className="campo-texto"
                  value={rascunho.global ? 'global' : 'projeto'}
                  onChange={(e) => setRascunho({ ...rascunho, global: e.target.value === 'global' })}
                >
                  <option value="global">Todos os projetos</option>
                  {projeto && <option value="projeto">Só em {projeto.nome}</option>}
                </select>
              </label>
              <label className="prompt-campo">
                <span>Atalho</span>
                <input
                  className="campo-texto"
                  value={rascunho.atalho}
                  placeholder="Aperte Ctrl+Shift+tecla"
                  onKeyDown={capturarAtalho}
                  onChange={() => undefined}
                  aria-describedby="dica-atalho"
                />
              </label>
              <label className="prompt-campo">
                <span>Tags</span>
                <input
                  className="campo-texto"
                  value={rascunho.tags}
                  placeholder="testes, revisão"
                  onChange={(e) => setRascunho({ ...rascunho, tags: e.target.value })}
                />
              </label>
            </div>
            <p className="dica" id="dica-atalho" data-atencao={dicaAtalho ? '' : undefined}>
              {dicaAtalho ?? 'Backspace tira o atalho.'}
            </p>
            <label className="prompt-campo">
              <span>Texto</span>
              <textarea
                className="campo-texto editor-prompts-texto"
                rows={10}
                value={rascunho.texto}
                maxLength={LIMITES_PROMPT.texto}
                onChange={(e) => setRascunho({ ...rascunho, texto: e.target.value })}
                required
              />
            </label>
            <p className="dica">
              {variaveis.length
                ? `A Bigorna vai perguntar: ${variaveis.join(', ')}`
                : 'Sem variáveis: o texto vai como está. Use {{nome}} para perguntar algo antes de enviar.'}
            </p>
            <div className="editor-prompts-acoes">
              {rascunho.id && (
                <button
                  type="button"
                  className="botao botao-perigo"
                  onClick={() => setApagar(prompts?.find((p) => p.id === rascunho.id) ?? null)}
                  disabled={ocupado}
                >
                  <Icon nome="lixeira" tamanho={14} /> Apagar
                </button>
              )}
              <button type="button" className="botao botao-fantasma" onClick={() => setRascunho(null)}>
                Fechar
              </button>
              <button type="submit" className="botao botao-brasa" disabled={ocupado}>
                <Icon nome="check" tamanho={14} /> Salvar
              </button>
            </div>
          </form>
        )}
      </section>

      <DialogoConfirmar
        aberto={apagar !== null}
        titulo={`Apagar "${apagar?.nome}"?`}
        confirmar="Apagar"
        perigo
        ocupado={ocupado}
        onConfirmar={confirmarApagar}
        onCancelar={() => setApagar(null)}
      >
        <p>
          {apagar?.inicial
            ? 'É do pacote inicial: dá para trazer de volta em "Restaurar pacote inicial".'
            : 'Não tem como desfazer. Se quiser guardar, exporte antes.'}
        </p>
      </DialogoConfirmar>
    </div>
  )
}
