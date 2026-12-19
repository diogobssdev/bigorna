import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { COLUNAS, PERFIL_PADRAO, TAMANHOS, type CardDetalhe, type Coluna, type EdicaoCard, type EventoCard } from '../../../shared/api'
import { ROTULO_IA, estadoDoCard, mensagemDeErro, quando, useCard, usePerfis, useProjetos, useSessoesIa } from '../dados'
import { Icon } from './Icon'
import { LigacoesRevisao } from './LigacoesRevisao'

interface PainelCardProps {
  id: string | null
  onFechar: () => void
  onComecar: (cardId: string, perfilId: string | null) => void
  onForjado: (x: number, y: number) => void
}

/**
 * Painel lateral com o card inteiro. Desliza da direita; Esc fecha.
 * Fica montado (escondido) para a animação de saída não cortar.
 */
export function PainelCard({ id, onFechar, onComecar, onForjado }: PainelCardProps): React.JSX.Element {
  const { detalhe } = useCard(id)
  const aberto = Boolean(id && detalhe)
  const painelRef = useRef<HTMLElement>(null)

  useEffect(() => {
    if (!id) return
    const aoTeclar = (evento: KeyboardEvent): void => {
      if (evento.key === 'Escape' && !evento.defaultPrevented) onFechar()
    }
    window.addEventListener('keydown', aoTeclar)
    return () => window.removeEventListener('keydown', aoTeclar)
  }, [id, onFechar])

  // O foco entra no painel ao abrir, para o teclado seguir onde o olho está.
  useEffect(() => {
    if (aberto) painelRef.current?.focus({ preventScroll: true })
  }, [aberto, id])

  // Portal: a animação de entrada da tela usa transform, que prenderia o
  // position: fixed dentro dela.
  return createPortal(
    <aside
      ref={painelRef}
      tabIndex={-1}
      className="painel-card"
      data-aberto={aberto || undefined}
      data-sobrepoe={aberto || undefined}
      aria-hidden={!aberto}
      aria-label="Detalhes do card"
      inert={!aberto}
    >
      {detalhe && <ConteudoCard detalhe={detalhe} onFechar={onFechar} onComecar={onComecar} onForjado={onForjado} />}
    </aside>,
    document.body
  )
}

interface ConteudoCardProps {
  detalhe: CardDetalhe
  onFechar: () => void
  onComecar: (cardId: string, perfilId: string | null) => void
  onForjado: (x: number, y: number) => void
}

function ConteudoCard({ detalhe, onFechar, onComecar, onForjado }: ConteudoCardProps): React.JSX.Element {
  const { card, subtarefas, eventos } = detalhe
  const projetos = useProjetos()
  const sessoes = useSessoesIa()
  const estadoIa = estadoDoCard(sessoes, card.id)
  const [erro, setErro] = useState<string | null>(null)
  const [confirmarExclusao, setConfirmarExclusao] = useState(false)
  const perfis = usePerfis()
  const [perfilEscolhido, setPerfilEscolhido] = useState<string | null>(card.perfilId)
  const kanban = window.bigorna.kanban

  useEffect(() => setConfirmarExclusao(false), [card.id])
  useEffect(() => setPerfilEscolhido(card.perfilId), [card.id, card.perfilId])

  // Com sessão aberta em outro perfil, começar vira trocar: a aba antiga fecha
  // e a nova sessão retoma pela passagem de contexto.
  const trocando = estadoIa !== null && perfilEscolhido !== card.perfilId
  const nomePerfil = (id: string | null): string => perfis.find((p) => p.id === id)?.nome ?? PERFIL_PADRAO
  // Perfis de cada parte: só vale mostrar quando o card passou por mais de um.
  const variosPerfis = new Set(eventos.map((e) => e.perfil).filter(Boolean)).size > 1

  const tentar = (acao: Promise<unknown>): void => {
    setErro(null)
    acao.catch((e: unknown) => setErro(mensagemDeErro(e)))
  }

  const editar = (edicao: EdicaoCard): void => tentar(kanban.editar(card.id, edicao))

  const mudarColuna = (coluna: Coluna, origem: HTMLElement): void => {
    tentar(
      kanban.mover(card.id, coluna, Number.MAX_SAFE_INTEGER).then(() => {
        if (coluna === 'Feito') {
          const caixa = origem.getBoundingClientRect()
          onForjado(caixa.left + caixa.width / 2, caixa.top + caixa.height / 2)
        }
      })
    )
  }

  const feitas = subtarefas.filter((s) => s.feita).length

  return (
    <div className="painel-card-conteudo">
      <header className="painel-card-topo">
        <span className="kcard-id">{card.id}</span>
        {estadoIa && (
          <span className="brasa" data-estado={estadoIa === 'terminou' ? 'apagada' : estadoIa}>
            <span className="brasa-ponto" aria-hidden="true" />
            <span>{ROTULO_IA[estadoIa]}</span>
          </span>
        )}
        <button type="button" className="icone-botao" onClick={onFechar} aria-label="Fechar painel" title="Fechar (Esc)">
          <Icon nome="fechar" tamanho={16} />
        </button>
      </header>

      <CampoTexto
        key={`t-${card.id}`}
        className="painel-card-titulo"
        valor={card.titulo}
        rotulo="Título"
        linhas={1}
        maximo={200}
        aoSalvar={(titulo) => editar({ titulo })}
      />

      <div className="painel-card-campos">
        <label>
          <span>Coluna</span>
          <select value={card.coluna} onChange={(e) => mudarColuna(e.target.value as Coluna, e.currentTarget)}>
            {COLUNAS.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span>Tamanho</span>
          <select value={card.tamanho} onChange={(e) => editar({ tamanho: e.target.value as EdicaoCard['tamanho'] })}>
            {TAMANHOS.map((t) => (
              <option key={t} value={t}>
                {t === 'P' ? 'P · pequeno' : t === 'M' ? 'M · médio' : 'G · grande'}
              </option>
            ))}
          </select>
        </label>
        <label className="campo-largo">
          <span>Projeto</span>
          <select
            value={card.projetoId ?? ''}
            onChange={(e) => {
              if (e.target.value === '+') {
                tentar(
                  window.bigorna.projetos.adicionar().then((novo) => {
                    if (novo) editar({ projetoId: novo.id })
                  })
                )
                return
              }
              editar({ projetoId: e.target.value || null })
            }}
          >
            <option value="">Nenhum (abre na sua pasta de usuário)</option>
            {projetos.map((p) => (
              <option key={p.id} value={p.id}>
                {p.nome}
              </option>
            ))}
            <option value="+">Adicionar pasta de projeto…</option>
          </select>
        </label>
      </div>

      {card.worktree && (
        <div className="painel-card-worktree">
          <Icon nome="pasta" tamanho={14} />
          <code title={card.worktree}>{card.worktree}</code>
          <button
            type="button"
            className="botao"
            onClick={() => tentar(kanban.removerWorktree(card.id))}
            title="Remove a pasta do worktree. Com mudança não commitada, o git recusa. A branch continua."
          >
            Remover worktree
          </button>
        </div>
      )}

      <LigacoesRevisao card={card} />

      {trocando && (
        <p className="dica" data-atencao>
          A sessão aberta em {nomePerfil(card.perfilId)} fecha e uma nova começa em {nomePerfil(perfilEscolhido)}, lendo a passagem
          de contexto. Peça antes à IA para atualizar a passagem.
        </p>
      )}
      <div className="painel-card-acoes">
        {perfis.length > 0 && (
          <select
            className="painel-card-perfil"
            value={perfilEscolhido ?? ''}
            onChange={(e) => setPerfilEscolhido(e.target.value || null)}
            aria-label="Perfil de conta do Claude Code"
            title="Conta do Claude Code usada neste card"
          >
            <option value="">{PERFIL_PADRAO}</option>
            {perfis.map((p) => (
              <option key={p.id} value={p.id}>
                {p.nome}
              </option>
            ))}
          </select>
        )}
        <button type="button" className="botao botao-brasa botao-grande" onClick={() => onComecar(card.id, perfilEscolhido)}>
          <Icon nome="play" tamanho={14} />
          {trocando ? `Trocar para ${nomePerfil(perfilEscolhido)}` : 'Começar no terminal'}
        </button>
        {confirmarExclusao ? (
          <button
            type="button"
            className="botao botao-perigo"
            onClick={() => tentar(kanban.excluir(card.id).then(onFechar))}
            onBlur={() => setConfirmarExclusao(false)}
            autoFocus
          >
            Excluir de vez?
          </button>
        ) : (
          <button
            type="button"
            className="icone-botao"
            onClick={() => setConfirmarExclusao(true)}
            aria-label="Excluir card"
            title="Excluir card"
          >
            <Icon nome="lixeira" tamanho={16} />
          </button>
        )}
      </div>

      {erro && (
        <p className="aviso" role="alert">
          {erro}
        </p>
      )}

      <section className="painel-card-secao">
        <h4>Descrição</h4>
        <CampoTexto
          key={`d-${card.id}`}
          valor={card.descricao}
          rotulo="Descrição"
          linhas={4}
          maximo={20000}
          dica="O contexto que a IA precisa: o quê, por quê, onde mexer."
          aoSalvar={(descricao) => editar({ descricao })}
        />
      </section>

      <section className="painel-card-secao">
        <h4>Critérios de aceite</h4>
        <CampoTexto
          key={`c-${card.id}`}
          valor={card.criterios}
          rotulo="Critérios de aceite"
          linhas={3}
          maximo={10000}
          dica="Um por linha. Critério concreto vira pedido claro para a IA."
          aoSalvar={(criterios) => editar({ criterios })}
        />
      </section>

      <section className="painel-card-secao">
        <h4>Passagem de contexto</h4>
        <CampoTexto
          key={`p-${card.id}`}
          valor={card.passagem}
          rotulo="Passagem de contexto"
          linhas={4}
          maximo={20000}
          dica="Objetivo, decisões, arquivos mexidos, o que falta. A IA atualiza ao parar; a próxima sessão começa daqui."
          aoSalvar={(passagem) => editar({ passagem })}
        />
      </section>

      <section className="painel-card-secao">
        <h4>Stack</h4>
        <CampoTexto
          key={`s-${card.id}`}
          valor={card.stack.join(', ')}
          rotulo="Stack"
          linhas={1}
          maximo={500}
          dica="Separe por vírgula: React, Kotlin, SQL."
          aoSalvar={(texto) =>
            editar({
              stack: texto
                .split(',')
                .map((s) => s.trim())
                .filter(Boolean)
            })
          }
        />
      </section>

      <section className="painel-card-secao">
        <h4>
          Subtarefas {subtarefas.length > 0 && <span className="contador">{`${feitas} de ${subtarefas.length}`}</span>}
        </h4>
        <ul className="subtarefas">
          {subtarefas.map((s) => (
            <li key={s.id} data-feita={s.feita || undefined}>
              <label>
                <input type="checkbox" checked={s.feita} onChange={(e) => tentar(kanban.marcarSubtarefa(s.id, e.target.checked))} />
                <span>{s.titulo}</span>
              </label>
              <button
                type="button"
                className="icone-botao icone-botao-mini"
                onClick={() => tentar(kanban.removerSubtarefa(s.id))}
                aria-label={`Remover subtarefa ${s.titulo}`}
              >
                <Icon nome="fechar" tamanho={12} />
              </button>
            </li>
          ))}
        </ul>
        <EntradaRapida
          placeholder="Nova subtarefa"
          maximo={300}
          aoEnviar={(titulo) => kanban.criarSubtarefa(card.id, titulo)}
          aoErrar={setErro}
        />
      </section>

      <section className="painel-card-secao">
        <h4>Linha do tempo</h4>
        <ol className="linha-tempo">
          {eventos.map((evento) => (
            <ItemLinhaTempo key={evento.id} evento={evento} comPerfil={variosPerfis} />
          ))}
        </ol>
        <EntradaRapida
          placeholder="Escreva um comentário"
          maximo={10000}
          multilinha
          aoEnviar={(texto) => kanban.comentar(card.id, texto)}
          aoErrar={setErro}
        />
      </section>
    </div>
  )
}

const QUEM: Record<EventoCard['autor'], string> = { voce: 'Você', ia: 'IA', sistema: 'Bigorna' }

function ItemLinhaTempo({ evento, comPerfil }: { evento: EventoCard; comPerfil: boolean }): React.JSX.Element {
  const perfil = comPerfil && evento.perfil ? <span className="chip lt-perfil">{evento.perfil}</span> : null
  if (evento.tipo === 'comentario' || evento.tipo === 'progresso') {
    return (
      <li className="lt-mensagem" data-tipo={evento.tipo} data-autor={evento.autor}>
        <header>
          <strong>{evento.tipo === 'progresso' ? `${QUEM[evento.autor]} · progresso` : QUEM[evento.autor]}</strong>
          {perfil}
          <time dateTime={evento.criadoEm} title={new Date(evento.criadoEm).toLocaleString('pt-BR')}>
            {quando(evento.criadoEm)}
          </time>
        </header>
        <p>{evento.texto}</p>
      </li>
    )
  }
  if (evento.tipo === 'comando' || evento.tipo === 'arquivo') {
    return (
      <li className="lt-codigo" title={new Date(evento.criadoEm).toLocaleString('pt-BR')}>
        <span className="lt-codigo-rotulo">{evento.tipo === 'comando' ? '$' : '✎'}</span>
        <code>{evento.texto}</code>
        {perfil}
      </li>
    )
  }
  return (
    <li className="lt-sistema">
      <span>{evento.texto}</span>
      {perfil}
      <time dateTime={evento.criadoEm}>{quando(evento.criadoEm)}</time>
    </li>
  )
}

interface CampoTextoProps {
  valor: string
  rotulo: string
  linhas: number
  maximo: number
  dica?: string
  className?: string
  aoSalvar: (valor: string) => void
}

/**
 * Edita no lugar e salva ao sair do campo. Enquanto o campo tem foco, o que
 * chega da IA não atropela o que você está digitando.
 */
function CampoTexto({ valor, rotulo, linhas, maximo, dica, className, aoSalvar }: CampoTextoProps): React.JSX.Element {
  const [rascunho, setRascunho] = useState(valor)
  const editando = useRef(false)

  useEffect(() => {
    if (!editando.current) setRascunho(valor)
  }, [valor])

  const salvar = (): void => {
    editando.current = false
    if (rascunho.trim() !== valor.trim()) aoSalvar(rascunho)
  }

  return (
    <textarea
      className={`campo-texto ${className ?? ''}`}
      value={rascunho}
      rows={linhas}
      maxLength={maximo}
      placeholder={dica}
      aria-label={rotulo}
      onFocus={() => {
        editando.current = true
      }}
      onChange={(e) => setRascunho(linhas === 1 ? e.target.value.replace(/\n/g, ' ') : e.target.value)}
      onBlur={salvar}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.preventDefault()
          editando.current = false
          setRascunho(valor)
          e.currentTarget.blur()
        }
        if (e.key === 'Enter' && (linhas === 1 || e.ctrlKey)) {
          e.preventDefault()
          e.currentTarget.blur()
        }
      }}
    />
  )
}

interface EntradaRapidaProps {
  placeholder: string
  maximo: number
  multilinha?: boolean
  aoEnviar: (texto: string) => Promise<unknown>
  aoErrar: (mensagem: string) => void
}

function EntradaRapida({ placeholder, maximo, multilinha, aoEnviar, aoErrar }: EntradaRapidaProps): React.JSX.Element {
  const [texto, setTexto] = useState('')
  const enviar = (): void => {
    if (!texto.trim()) return
    const atual = texto
    setTexto('')
    aoEnviar(atual).catch((e: unknown) => {
      setTexto(atual)
      aoErrar(mensagemDeErro(e))
    })
  }
  return (
    <div className="entrada-rapida">
      <textarea
        rows={multilinha ? 2 : 1}
        value={texto}
        maxLength={maximo}
        placeholder={placeholder}
        aria-label={placeholder}
        onChange={(e) => setTexto(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && (!multilinha || !e.shiftKey)) {
            e.preventDefault()
            enviar()
          }
        }}
      />
      <button type="button" className="botao" onClick={enviar} disabled={!texto.trim()}>
        {multilinha ? 'Comentar' : 'Adicionar'}
      </button>
    </div>
  )
}
