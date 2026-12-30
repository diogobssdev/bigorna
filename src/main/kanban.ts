import { AsyncLocalStorage } from 'node:async_hooks'
import { EventEmitter } from 'node:events'
import { basename } from 'node:path'
import {
  COLUNAS,
  LIMITES_CARD,
  LIMITES_CHECKPOINT,
  LIMITE_REGISTRO,
  MODOS_PERMISSAO,
  MODO_PADRAO,
  TAMANHOS,
  type ConfigProjeto,
  type Autor,
  type Card,
  type CardDetalhe,
  type Coluna,
  type EdicaoCard,
  type EventoCard,
  type EventoComCard,
  type ModoPermissao,
  type NovoCard,
  type Projeto,
  type Subtarefa,
  type Tamanho,
  type TipoEvento
} from '../shared/api'
import { banco, transacao } from './banco'

/**
 * Regras do Kanban. Tanto o renderer (por IPC) quanto o Claude Code (por MCP)
 * passam por aqui, então toda entrada é validada neste arquivo.
 */

/** Erro com mensagem que pode ir direto para quem usa ou para a IA. */
export class ErroKanban extends Error {}

export const mudancas = new EventEmitter()
const avisarCards = (): boolean => mudancas.emit('cards')
const avisarProjetos = (): boolean => mudancas.emit('projetos')

export const agora = (): string => new Date().toISOString()

/**
 * Perfil de conta de quem está agindo agora. O MCP e os hooks rodam o pedido
 * dentro de comPerfil, e todo evento da IA ou do sistema gravado no meio
 * leva o nome do perfil, sem passar parâmetro por todas as funções.
 */
const perfilDaAcao = new AsyncLocalStorage<string>()

export function comPerfil<T>(perfil: string | null, trabalho: () => T): T {
  return perfil ? perfilDaAcao.run(perfil, trabalho) : trabalho()
}

/* ───────────── validação ───────────── */

export function texto(valor: unknown, campo: string, max: number, obrigatorio = false): string {
  if (valor === undefined || valor === null) {
    if (obrigatorio) throw new ErroKanban(`${campo} é obrigatório`)
    return ''
  }
  if (typeof valor !== 'string') throw new ErroKanban(`${campo} precisa ser texto`)
  const limpo = valor.replace(/\r\n/g, '\n').trim()
  if (obrigatorio && !limpo) throw new ErroKanban(`${campo} é obrigatório`)
  if (limpo.length > max) throw new ErroKanban(`${campo} passa de ${max} caracteres`)
  return limpo
}

export function coluna(valor: unknown): Coluna {
  if (typeof valor === 'string' && (COLUNAS as readonly string[]).includes(valor)) return valor as Coluna
  throw new ErroKanban(`Coluna inválida. Use uma destas: ${COLUNAS.join(', ')}`)
}

function tamanho(valor: unknown): Tamanho {
  if (typeof valor === 'string' && (TAMANHOS as readonly string[]).includes(valor)) return valor as Tamanho
  throw new ErroKanban('Tamanho inválido. Use P, M ou G')
}

function stack(valor: unknown): string[] {
  if (!Array.isArray(valor)) throw new ErroKanban('Stack precisa ser uma lista')
  const itens = valor
    .map((item) => texto(item, 'Item da stack', LIMITES_CARD.stackItem))
    .filter(Boolean)
  if (itens.length > LIMITES_CARD.stackItens) throw new ErroKanban('Stack com itens demais')
  return [...new Set(itens)]
}

export function idCard(valor: unknown): string {
  if (typeof valor !== 'string' || !/^[A-Z]{1,8}-\d{1,9}$/.test(valor)) {
    throw new ErroKanban('Id de card inválido (formato esperado: CARD-12)')
  }
  return valor
}

function projetoId(valor: unknown): string | null {
  if (valor === null || valor === undefined || valor === '') return null
  if (typeof valor !== 'string') throw new ErroKanban('Projeto inválido')
  const existe = banco().prepare('SELECT 1 FROM projetos WHERE id = ?').get(valor)
  if (!existe) throw new ErroKanban('Projeto não encontrado')
  return valor
}

/* ───────────── leitura ───────────── */

interface LinhaCard {
  id: string
  titulo: string
  descricao: string
  criterios: string
  passagem: string
  coluna: string
  stack: string
  tamanho: string
  projeto_id: string | null
  worktree: string | null
  perfil_id: string | null
  checkpoint_id: number | null
  commit_aprovado: string | null
  ordem: number
  criado_em: string
  atualizado_em: string
  concluido_em: string | null
}

function paraCard(linha: LinhaCard): Card {
  let pilha: string[] = []
  try {
    const lido: unknown = JSON.parse(linha.stack)
    if (Array.isArray(lido)) pilha = lido.filter((item): item is string => typeof item === 'string')
  } catch {
    // Stack corrompida não pode derrubar a lista inteira.
  }
  return {
    id: linha.id,
    titulo: linha.titulo,
    descricao: linha.descricao,
    criterios: linha.criterios,
    passagem: linha.passagem,
    coluna: linha.coluna as Coluna,
    stack: pilha,
    tamanho: linha.tamanho as Tamanho,
    projetoId: linha.projeto_id,
    worktree: linha.worktree,
    perfilId: linha.perfil_id,
    checkpointId: linha.checkpoint_id,
    commitAprovado: linha.commit_aprovado,
    ordem: linha.ordem,
    criadoEm: linha.criado_em,
    atualizadoEm: linha.atualizado_em,
    concluidoEm: linha.concluido_em
  }
}

export function listarCards(filtro?: Coluna): Card[] {
  const sql = 'SELECT * FROM cards' + (filtro ? ' WHERE coluna = ?' : '') + ' ORDER BY ordem, criado_em'
  const linhas = (filtro ? banco().prepare(sql).all(filtro) : banco().prepare(sql).all()) as unknown as LinhaCard[]
  return linhas.map(paraCard)
}

function cardOuErro(id: string): Card {
  const linha = banco().prepare('SELECT * FROM cards WHERE id = ?').get(id) as LinhaCard | undefined
  if (!linha) throw new ErroKanban(`Card ${id} não existe`)
  return paraCard(linha)
}

export function lerCard(id: string): CardDetalhe | null {
  const linha = banco().prepare('SELECT * FROM cards WHERE id = ?').get(id) as LinhaCard | undefined
  if (!linha) return null
  const subtarefas = (
    banco().prepare('SELECT * FROM subtarefas WHERE card_id = ? ORDER BY ordem, id').all(id) as {
      id: number
      card_id: string
      titulo: string
      feita: number
    }[]
  ).map((s): Subtarefa => ({ id: s.id, cardId: s.card_id, titulo: s.titulo, feita: s.feita === 1 }))
  // As 200 mais recentes bastam para a linha do tempo; o resto fica no banco.
  const eventos = (
    banco()
      .prepare('SELECT * FROM eventos WHERE card_id = ? ORDER BY id DESC LIMIT 200')
      .all(id) as { id: number; card_id: string; tipo: string; autor: string; texto: string; criado_em: string; perfil: string | null }[]
  )
    .reverse()
    .map(
      (e): EventoCard => ({
        id: e.id,
        cardId: e.card_id,
        tipo: e.tipo as TipoEvento,
        autor: e.autor as Autor,
        texto: e.texto,
        criadoEm: e.criado_em,
        perfil: e.perfil
      })
    )
  return { card: paraCard(linha), subtarefas, eventos }
}

interface LinhaEventoComCard {
  id: number
  card_id: string
  tipo: string
  autor: string
  texto: string
  criado_em: string
  perfil: string | null
  titulo_card: string
  coluna_card: string
}

const SELECT_EVENTO_COM_CARD = `
  SELECT e.*, c.titulo AS titulo_card, c.coluna AS coluna_card
  FROM eventos e JOIN cards c ON c.id = e.card_id`

function paraEventoComCard(e: LinhaEventoComCard): EventoComCard {
  return {
    id: e.id,
    cardId: e.card_id,
    tipo: e.tipo as TipoEvento,
    autor: e.autor as Autor,
    texto: e.texto,
    criadoEm: e.criado_em,
    perfil: e.perfil,
    tituloCard: e.titulo_card,
    colunaCard: (COLUNAS as readonly string[]).includes(e.coluna_card) ? (e.coluna_card as Coluna) : 'A fazer'
  }
}

/** O que a IA e o sistema fizeram em qualquer card. O que você mesmo fez fica de fora. */
export function registroRecente(): EventoComCard[] {
  return (
    banco()
      .prepare(`${SELECT_EVENTO_COM_CARD} WHERE e.autor <> 'voce' ORDER BY e.id DESC LIMIT ?`)
      .all(LIMITE_REGISTRO) as unknown as LinhaEventoComCard[]
  ).map(paraEventoComCard)
}

/** Eventos de todos os cards entre dois instantes ISO (início incluso, fim não). */
export function eventosEntre(inicio: string, fim: string): EventoComCard[] {
  return (
    banco()
      .prepare(`${SELECT_EVENTO_COM_CARD} WHERE e.criado_em >= ? AND e.criado_em < ? ORDER BY e.id LIMIT 5000`)
      .all(inicio, fim) as unknown as LinhaEventoComCard[]
  ).map(paraEventoComCard)
}

/* ───────────── escrita ───────────── */

export function registrarEvento(cardId: string, tipo: TipoEvento, autor: Autor, conteudo: string): void {
  banco()
    .prepare('INSERT INTO eventos (card_id, tipo, autor, texto, criado_em, perfil) VALUES (?, ?, ?, ?, ?, ?)')
    .run(cardId, tipo, autor, conteudo.slice(0, LIMITES_CARD.comentario), agora(), autor === 'voce' ? null : (perfilDaAcao.getStore() ?? null))
}

/** Para eventos que chegam de fora (hooks): avisa a interface depois de gravar. */
export function registrarEventoExterno(cardId: string, tipo: TipoEvento, autor: Autor, conteudo: string): void {
  if (!banco().prepare('SELECT 1 FROM cards WHERE id = ?').get(cardId)) return
  registrarEvento(cardId, tipo, autor, conteudo)
  avisarCards()
}

function proximoId(): string {
  const linha = banco()
    .prepare(
      `INSERT INTO contadores (nome, valor) VALUES ('card', 1)
       ON CONFLICT(nome) DO UPDATE SET valor = valor + 1
       RETURNING valor`
    )
    .get() as { valor: number }
  return `CARD-${linha.valor}`
}

function proximaOrdem(destino: Coluna): number {
  const linha = banco().prepare('SELECT MAX(ordem) AS maior FROM cards WHERE coluna = ?').get(destino) as {
    maior: number | null
  }
  return (linha.maior ?? 0) + 1
}

export function criarCard(entrada: NovoCard, autor: Autor): Card {
  const titulo = texto(entrada.titulo, 'Título', LIMITES_CARD.titulo, true)
  const destino = entrada.coluna === undefined ? 'A fazer' : coluna(entrada.coluna)
  const card = transacao(() => {
    const id = proximoId()
    const momento = agora()
    banco()
      .prepare(
        `INSERT INTO cards (id, titulo, descricao, criterios, coluna, stack, tamanho, projeto_id, ordem, criado_em, atualizado_em, concluido_em)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        id,
        titulo,
        texto(entrada.descricao, 'Descrição', LIMITES_CARD.descricao),
        texto(entrada.criterios, 'Critérios', LIMITES_CARD.criterios),
        destino,
        JSON.stringify(entrada.stack === undefined ? [] : stack(entrada.stack)),
        entrada.tamanho === undefined ? 'M' : tamanho(entrada.tamanho),
        projetoId(entrada.projetoId),
        proximaOrdem(destino),
        momento,
        momento,
        destino === 'Feito' ? momento : null
      )
    registrarEvento(id, 'criado', autor, autor === 'ia' ? 'Criado pela IA' : 'Card criado')
    return cardOuErro(id)
  })
  avisarCards()
  return card
}

export function editarCard(id: string, edicao: EdicaoCard, autor: Autor): Card {
  const atual = cardOuErro(id)
  const novo = {
    titulo: edicao.titulo === undefined ? atual.titulo : texto(edicao.titulo, 'Título', LIMITES_CARD.titulo, true),
    descricao:
      edicao.descricao === undefined ? atual.descricao : texto(edicao.descricao, 'Descrição', LIMITES_CARD.descricao),
    criterios:
      edicao.criterios === undefined ? atual.criterios : texto(edicao.criterios, 'Critérios', LIMITES_CARD.criterios),
    passagem:
      edicao.passagem === undefined ? atual.passagem : texto(edicao.passagem, 'Passagem', LIMITES_CARD.passagem),
    stack: edicao.stack === undefined ? atual.stack : stack(edicao.stack),
    tamanho: edicao.tamanho === undefined ? atual.tamanho : tamanho(edicao.tamanho),
    projetoId: edicao.projetoId === undefined ? atual.projetoId : projetoId(edicao.projetoId)
  }
  const card = transacao(() => {
    banco()
      .prepare(
        `UPDATE cards SET titulo = ?, descricao = ?, criterios = ?, passagem = ?, stack = ?, tamanho = ?, projeto_id = ?, atualizado_em = ?
         WHERE id = ?`
      )
      .run(
        novo.titulo,
        novo.descricao,
        novo.criterios,
        novo.passagem,
        JSON.stringify(novo.stack),
        novo.tamanho,
        novo.projetoId,
        agora(),
        id
      )
    if (autor === 'ia') {
      const soPassagem = Object.keys(edicao).every((campo) => campo === 'passagem')
      registrarEvento(id, 'editado', autor, soPassagem ? 'A IA atualizou a passagem de contexto' : 'A IA editou o card')
    }
    return cardOuErro(id)
  })
  avisarCards()
  return card
}

/** Move para a coluna, na posição pedida (0 = topo). Renumera a coluna inteira. */
export function moverCard(id: string, destino: Coluna, indice: number, autor: Autor): void {
  const atual = cardOuErro(id)
  transacao(() => {
    const vizinhos = listarCards(destino).filter((c) => c.id !== id)
    const posicao = Math.max(0, Math.min(Number.isInteger(indice) ? indice : vizinhos.length, vizinhos.length))
    vizinhos.splice(posicao, 0, atual)
    const ordenar = banco().prepare('UPDATE cards SET ordem = ? WHERE id = ?')
    vizinhos.forEach((card, i) => ordenar.run(i + 1, card.id))

    if (atual.coluna !== destino) {
      const momento = agora()
      banco()
        .prepare('UPDATE cards SET coluna = ?, atualizado_em = ?, concluido_em = ? WHERE id = ?')
        .run(destino, momento, destino === 'Feito' ? momento : null, id)
      const verbo = destino === 'Feito' ? 'Forjado' : `Movido para ${destino}`
      registrarEvento(id, 'movido', autor, `${verbo} (de ${atual.coluna})`)
    }
  })
  avisarCards()
  // As automações escutam isto; só mudança de coluna conta, não reordenar.
  if (atual.coluna !== destino) mudancas.emit('movido', { cardId: id, de: atual.coluna, para: destino, autor })
}

export function comentarCard(id: string, conteudo: unknown, autor: Autor, tipo: 'comentario' | 'progresso' = 'comentario'): void {
  cardOuErro(id)
  registrarEvento(id, tipo, autor, texto(conteudo, 'Comentário', LIMITES_CARD.comentario, true))
  banco().prepare('UPDATE cards SET atualizado_em = ? WHERE id = ?').run(agora(), id)
  avisarCards()
}

export function criarSubtarefa(id: string, titulo: unknown, autor: Autor): Subtarefa {
  cardOuErro(id)
  const limpo = texto(titulo, 'Subtarefa', LIMITES_CARD.subtarefa, true)
  const subtarefa = transacao(() => {
    const { maior } = banco().prepare('SELECT MAX(ordem) AS maior FROM subtarefas WHERE card_id = ?').get(id) as {
      maior: number | null
    }
    const resultado = banco()
      .prepare('INSERT INTO subtarefas (card_id, titulo, feita, ordem) VALUES (?, ?, 0, ?)')
      .run(id, limpo, (maior ?? 0) + 1)
    if (autor === 'ia') registrarEvento(id, 'subtarefa', autor, `Subtarefa criada: ${limpo}`)
    return { id: Number(resultado.lastInsertRowid), cardId: id, titulo: limpo, feita: false }
  })
  avisarCards()
  return subtarefa
}

function subtarefaOuErro(subtarefaId: unknown): { id: number; card_id: string; titulo: string } {
  if (typeof subtarefaId !== 'number' || !Number.isInteger(subtarefaId)) throw new ErroKanban('Subtarefa inválida')
  const linha = banco().prepare('SELECT id, card_id, titulo FROM subtarefas WHERE id = ?').get(subtarefaId) as
    | { id: number; card_id: string; titulo: string }
    | undefined
  if (!linha) throw new ErroKanban('Subtarefa não encontrada')
  return linha
}

export function marcarSubtarefa(subtarefaId: unknown, feita: unknown, autor: Autor, cardEsperado?: string): void {
  const linha = subtarefaOuErro(subtarefaId)
  if (cardEsperado && linha.card_id !== cardEsperado) throw new ErroKanban('Essa subtarefa não é deste card')
  if (typeof feita !== 'boolean') throw new ErroKanban('Valor inválido')
  transacao(() => {
    banco().prepare('UPDATE subtarefas SET feita = ? WHERE id = ?').run(feita ? 1 : 0, linha.id)
    if (autor === 'ia' && feita) registrarEvento(linha.card_id, 'subtarefa', autor, `Subtarefa concluída: ${linha.titulo}`)
  })
  avisarCards()
}

export function removerSubtarefa(subtarefaId: unknown): void {
  const linha = subtarefaOuErro(subtarefaId)
  banco().prepare('DELETE FROM subtarefas WHERE id = ?').run(linha.id)
  avisarCards()
}

export function excluirCard(id: string): void {
  cardOuErro(id)
  banco().prepare('DELETE FROM cards WHERE id = ?').run(id)
  avisarCards()
}

/* ───────────── projetos ───────────── */

interface LinhaProjeto {
  id: string
  nome: string
  pasta: string
  modo_permissao: string
  worktree: number
  checkpoints_max: number
}

function paraProjeto(linha: LinhaProjeto): Projeto {
  return {
    id: linha.id,
    nome: linha.nome,
    pasta: linha.pasta,
    // Valor estranho no banco volta ao modo mais seguro, nunca a um mais solto.
    modoPermissao: (MODOS_PERMISSAO as readonly string[]).includes(linha.modo_permissao)
      ? (linha.modo_permissao as ModoPermissao)
      : 'default',
    worktree: linha.worktree === 1,
    checkpointsMax: linha.checkpoints_max
  }
}

const COLUNAS_PROJETO = 'p.id, p.nome, p.pasta, p.modo_permissao, p.worktree, p.checkpoints_max'

export function listarProjetos(): Projeto[] {
  const linhas = banco().prepare(`SELECT ${COLUNAS_PROJETO} FROM projetos p ORDER BY p.nome`).all()
  return (linhas as unknown as LinhaProjeto[]).map(paraProjeto)
}

export function projetoPorId(id: string): Projeto | null {
  const linha = banco().prepare(`SELECT ${COLUNAS_PROJETO} FROM projetos p WHERE p.id = ?`).get(id)
  return linha ? paraProjeto(linha as unknown as LinhaProjeto) : null
}

export function projetoDoCard(cardId: string): Projeto | null {
  const linha = banco()
    .prepare(`SELECT ${COLUNAS_PROJETO} FROM cards c JOIN projetos p ON p.id = c.projeto_id WHERE c.id = ?`)
    .get(cardId)
  return linha ? paraProjeto(linha as unknown as LinhaProjeto) : null
}

export function adicionarProjeto(pasta: string): Projeto {
  const existente = banco().prepare('SELECT id FROM projetos WHERE pasta = ?').get(pasta) as { id: string } | undefined
  if (existente) return projetoPorId(existente.id) as Projeto
  const id = `p${Date.now().toString(36)}`
  banco()
    .prepare('INSERT INTO projetos (id, nome, pasta, modo_permissao, criado_em) VALUES (?, ?, ?, ?, ?)')
    .run(id, basename(pasta) || pasta, pasta, MODO_PADRAO, agora())
  avisarProjetos()
  return projetoPorId(id) as Projeto
}

export function configurarProjeto(id: unknown, config: ConfigProjeto): Projeto {
  if (typeof id !== 'string') throw new ErroKanban('Projeto inválido')
  const atual = projetoPorId(id)
  if (!atual) throw new ErroKanban('Projeto não encontrado')
  const modo = config.modoPermissao ?? atual.modoPermissao
  if (!(MODOS_PERMISSAO as readonly string[]).includes(modo)) throw new ErroKanban('Modo de permissão inválido')
  const worktree = config.worktree ?? atual.worktree
  if (typeof worktree !== 'boolean') throw new ErroKanban('Valor inválido')
  const maximo = config.checkpointsMax ?? atual.checkpointsMax
  const [min, max] = LIMITES_CHECKPOINT.maximo
  if (!Number.isInteger(maximo) || maximo < min || maximo > max) {
    throw new ErroKanban(`Guarde entre ${min} e ${max} checkpoints`)
  }
  banco()
    .prepare('UPDATE projetos SET modo_permissao = ?, worktree = ?, checkpoints_max = ? WHERE id = ?')
    .run(modo, worktree ? 1 : 0, maximo, id)
  avisarProjetos()
  return projetoPorId(id) as Projeto
}

/** Lembra o perfil da última sessão do card, para a próxima abrir no mesmo. */
export function definirPerfilDoCard(cardId: string, perfilId: string | null): void {
  banco().prepare('UPDATE cards SET perfil_id = ? WHERE id = ?').run(perfilId, cardId)
  avisarCards()
}

/** Liga ao card o checkpoint do início da tarefa e, ao aprovar, o commit. */
export function definirRevisaoDoCard(cardId: string, campos: { checkpointId?: number; commitAprovado?: string | null }): void {
  if (campos.checkpointId !== undefined) banco().prepare('UPDATE cards SET checkpoint_id = ? WHERE id = ?').run(campos.checkpointId, cardId)
  if (campos.commitAprovado !== undefined) banco().prepare('UPDATE cards SET commit_aprovado = ? WHERE id = ?').run(campos.commitAprovado, cardId)
  avisarCards()
}

/** Guarda (ou limpa) a pasta do worktree do card. Quem cria e remove é o worktree.ts. */
export function definirWorktree(cardId: string, pasta: string | null): void {
  banco().prepare('UPDATE cards SET worktree = ? WHERE id = ?').run(pasta, cardId)
  avisarCards()
}

export function removerProjeto(id: unknown): void {
  if (typeof id !== 'string') throw new ErroKanban('Projeto inválido')
  banco().prepare('DELETE FROM projetos WHERE id = ?').run(id)
  avisarProjetos()
  avisarCards()
}

/* ───────────── primeiros cards ───────────── */

/** Na primeira abertura, cards que ensinam a usar a própria Bigorna. */
export function semearBoasVindas(): void {
  const cards: NovoCard[] = [
    {
      titulo: 'Conheça a oficina',
      descricao:
        'Arraste este card entre as colunas, abra o painel com um clique e escreva um comentário. Tudo fica salvo só na sua máquina.',
      criterios: 'Card movido para Em progresso\nUm comentário escrito',
      stack: ['Bigorna'],
      tamanho: 'P'
    },
    {
      titulo: 'Ligue um projeto seu',
      descricao:
        'No Terminal, use o + nas abas de projeto para adicionar a pasta de um repositório. Depois escolha esse projeto num card: o Claude Code vai abrir direto nela.',
      criterios: 'Projeto adicionado\nCard ligado ao projeto',
      stack: ['Bigorna'],
      tamanho: 'P'
    },
    {
      titulo: 'Mande a IA trabalhar num card',
      descricao:
        'No painel do card, aperte Começar no terminal. O Claude Code abre já sabendo qual é o card, lê os detalhes pelo MCP da Bigorna e devolve o progresso aqui.',
      criterios: 'Claude Code aberto a partir do card\nStatus da IA aparecendo no card\nCard em Feito no fim',
      stack: ['Bigorna', 'Claude Code'],
      tamanho: 'M'
    }
  ]
  for (const card of cards) criarCard(card, 'sistema')
}
