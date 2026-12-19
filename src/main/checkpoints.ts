import { existsSync } from 'node:fs'
import { LIMITES_CHECKPOINT, type Checkpoint, type LinhaDoTempo, type OrigemCheckpoint, type ResultadoVolta } from '../shared/api'
import { banco } from './banco'
import {
  apagarRefs,
  arvoreAtual,
  arvoreDoCommit,
  commitAtual,
  fotografar,
  guardarArvore,
  iniciarRepo,
  mudancasEntre,
  raizDoRepo,
  voltarPara
} from './checkpointsGit'
import { ErroKanban, agora, mudancas, projetoPorId, registrarEventoExterno, texto } from './kanban'

/**
 * Checkpoints por projeto: o banco lembra quando, de que card e por quê; o
 * conteúdo mora no próprio repositório (checkpointsGit.ts). Nada aqui apaga
 * trabalho: voltar sempre guarda antes o estado atual.
 */

const avisar = (projetoId: string): boolean => mudancas.emit('checkpoints', projetoId)

interface LinhaCheckpoint {
  id: number
  projeto_id: string
  pasta: string
  card_id: string | null
  titulo_card: string | null
  ref: string
  commit_git: string
  arvore: string
  head: string | null
  origem: string
  descricao: string
  criado_em: string
}

const ORIGENS: readonly OrigemCheckpoint[] = ['tarefa', 'manual', 'antes-de-voltar', 'aprovado']

function paraCheckpoint(linha: LinhaCheckpoint, mudadosDepois: number | null = null): Checkpoint {
  return {
    id: linha.id,
    projetoId: linha.projeto_id,
    pasta: linha.pasta,
    cardId: linha.card_id,
    tituloCard: linha.titulo_card,
    commit: linha.commit_git,
    head: linha.head,
    origem: ORIGENS.includes(linha.origem as OrigemCheckpoint) ? (linha.origem as OrigemCheckpoint) : 'manual',
    descricao: linha.descricao,
    criadoEm: linha.criado_em,
    mudadosDepois
  }
}

const SELECT = `SELECT k.*, c.titulo AS titulo_card FROM checkpoints k LEFT JOIN cards c ON c.id = k.card_id`

function linhaPorId(id: unknown): LinhaCheckpoint {
  if (typeof id !== 'number' || !Number.isInteger(id)) throw new ErroKanban('Checkpoint inválido')
  const linha = banco().prepare(`${SELECT} WHERE k.id = ?`).get(id) as LinhaCheckpoint | undefined
  if (!linha) throw new ErroKanban('Checkpoint não encontrado (pode ter sido apagado na limpeza)')
  return linha
}

export function checkpointPorId(id: number): Checkpoint | null {
  const linha = banco().prepare(`${SELECT} WHERE k.id = ?`).get(id) as LinhaCheckpoint | undefined
  return linha ? paraCheckpoint(linha) : null
}

/** Árvore guardada de um checkpoint (para a revisão comparar com agora). */
export function arvoreDoCheckpoint(id: number): { pasta: string; arvore: string } | null {
  const linha = banco().prepare('SELECT pasta, arvore FROM checkpoints WHERE id = ?').get(id) as
    | { pasta: string; arvore: string }
    | undefined
  return linha ?? null
}

/* ───────────── uma operação por repositório de cada vez ───────────── */

const filas = new Map<string, Promise<unknown>>()

/** Dois checkpoints (ou um checkpoint e uma volta) no mesmo repo nunca rodam juntos. */
export function naFila<T>(raiz: string, trabalho: () => Promise<T>): Promise<T> {
  const chave = raiz.toLowerCase()
  const anterior = filas.get(chave) ?? Promise.resolve()
  const proximo = anterior.catch(() => undefined).then(trabalho)
  filas.set(chave, proximo)
  void proximo.finally(() => {
    if (filas.get(chave) === proximo) filas.delete(chave)
  }).catch(() => undefined)
  return proximo
}

/* ───────────── criar e limpar ───────────── */

/** Checkpoints que uma sessão aberta ainda usa como base: a limpeza não apaga. */
const protegidos = new Map<number, number>()

export function protegerCheckpoint(id: number): void {
  protegidos.set(id, (protegidos.get(id) ?? 0) + 1)
}

export function liberarCheckpoint(id: number): void {
  const n = (protegidos.get(id) ?? 0) - 1
  if (n > 0) protegidos.set(id, n)
  else protegidos.delete(id)
}

export interface PedidoCheckpoint {
  projetoId: string
  /** Pasta onde o trabalho acontece (a do projeto ou o worktree do card). */
  pasta: string
  cardId: string | null
  origem: OrigemCheckpoint
  descricao: string
}

/**
 * Guarda o estado da pasta. Devolve null quando ela não é repositório git:
 * quem chama decide se avisa. A árvore pronta (arvore) evita refazer o
 * `add -A` quando quem chama acabou de calcular o estado atual.
 */
export async function criarCheckpoint(pedido: PedidoCheckpoint, arvore?: string): Promise<Checkpoint | null> {
  const raiz = await raizDoRepo(pedido.pasta)
  if (!raiz) return null
  const descricao = pedido.descricao.slice(0, LIMITES_CHECKPOINT.descricao)
  const foto = await naFila(raiz, async () =>
    arvore ? guardarArvore(raiz, arvore, `Bigorna: ${descricao || pedido.origem}`) : fotografar(raiz, `Bigorna: ${descricao || pedido.origem}`)
  )
  const resultado = banco()
    .prepare(
      `INSERT INTO checkpoints (projeto_id, pasta, card_id, ref, commit_git, arvore, head, origem, descricao, criado_em)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(pedido.projetoId, raiz, pedido.cardId, foto.ref, foto.commit, foto.arvore, foto.head, pedido.origem, descricao, agora())
  const id = Number(resultado.lastInsertRowid)
  await limpar(pedido.projetoId).catch(() => undefined)
  avisar(pedido.projetoId)
  return checkpointPorId(id)
}

/** Mantém os últimos N do projeto; os mais antigos perdem a ref (o git recolhe depois). */
async function limpar(projetoId: string): Promise<void> {
  const projeto = projetoPorId(projetoId)
  if (!projeto) return
  const sobras = banco()
    .prepare('SELECT id, pasta, ref FROM checkpoints WHERE projeto_id = ? ORDER BY id DESC LIMIT -1 OFFSET ?')
    .all(projetoId, projeto.checkpointsMax) as { id: number; pasta: string; ref: string }[]
  const apagar = sobras.filter((s) => !protegidos.has(s.id))
  if (apagar.length === 0) return
  const porPasta = new Map<string, { id: number; ref: string }[]>()
  for (const s of apagar) porPasta.set(s.pasta, [...(porPasta.get(s.pasta) ?? []), s])
  const remover = banco().prepare('DELETE FROM checkpoints WHERE id = ?')
  for (const [pasta, itens] of porPasta) {
    // Pasta que sumiu (worktree removido): a linha sai do banco mesmo assim.
    if (existsSync(pasta)) await naFila(pasta, () => apagarRefs(pasta, itens.map((i) => i.ref))).catch(() => undefined)
    for (const item of itens) remover.run(item.id)
  }
}

/* ───────────── linha do tempo ───────────── */

export async function linhaDoTempo(projetoId: unknown): Promise<LinhaDoTempo> {
  if (typeof projetoId !== 'string') throw new ErroKanban('Projeto inválido')
  const projeto = projetoPorId(projetoId)
  if (!projeto) throw new ErroKanban('Projeto não encontrado')
  const base = { projetoId, pasta: projeto.pasta, maximo: projeto.checkpointsMax }
  if (!existsSync(projeto.pasta)) return { ...base, estado: 'sem-pasta', checkpoints: [] }
  if (!(await raizDoRepo(projeto.pasta))) return { ...base, estado: 'sem-git', checkpoints: [] }

  const linhas = banco().prepare(`${SELECT} WHERE k.projeto_id = ? ORDER BY k.id DESC`).all(projetoId) as unknown as LinhaCheckpoint[]
  // Uma árvore do "agora" por pasta (projeto e cada worktree), calculada uma vez.
  const agoraPorPasta = new Map<string, string | null>()
  for (const pasta of new Set(linhas.map((l) => l.pasta))) {
    agoraPorPasta.set(pasta, existsSync(pasta) ? await naFila(pasta, () => arvoreAtual(pasta)).catch(() => null) : null)
  }
  const checkpoints: Checkpoint[] = []
  for (const linha of linhas) {
    const atual = agoraPorPasta.get(linha.pasta) ?? null
    const contagem = atual ? await mudancasEntre(linha.pasta, linha.arvore, atual).then((m) => m.length).catch(() => null) : null
    checkpoints.push(paraCheckpoint(linha, contagem))
  }
  return { ...base, estado: 'ok', checkpoints }
}

export async function checkpointManual(projetoId: unknown, descricao: unknown): Promise<Checkpoint> {
  if (typeof projetoId !== 'string') throw new ErroKanban('Projeto inválido')
  const projeto = projetoPorId(projetoId)
  if (!projeto) throw new ErroKanban('Projeto não encontrado')
  const desc = texto(descricao, 'Descrição', LIMITES_CHECKPOINT.descricao)
  const criado = await criarCheckpoint({ projetoId, pasta: projeto.pasta, cardId: null, origem: 'manual', descricao: desc || 'Checkpoint manual' })
  if (!criado) throw new ErroKanban(`${projeto.nome} não é um repositório git`)
  return criado
}

/* ───────────── voltar ───────────── */

/**
 * Guarda o estado atual (checkpoint "antes de voltar") e deixa os arquivos
 * como no checkpoint pedido. Voltar ao de segurança desfaz a volta.
 */
export async function voltarAoCheckpoint(id: unknown, motivo = 'Antes de voltar'): Promise<ResultadoVolta> {
  const alvo = linhaPorId(id)
  if (!existsSync(alvo.pasta)) throw new ErroKanban(`A pasta do checkpoint não existe mais: ${alvo.pasta}`)
  const raiz = alvo.pasta
  const resultado = await naFila(raiz, async () => {
    // A ref pode ter sido apagada à mão; o commit, se o gc ainda não levou, serve.
    const arvoreAlvo = await arvoreDoCommit(raiz, alvo.commit_git)
    if (!arvoreAlvo) throw new ErroKanban('O commit deste checkpoint não existe mais no repositório')
    const atual = await arvoreAtual(raiz)
    const foto = await guardarArvore(raiz, atual, `Bigorna: ${motivo} #${alvo.id}`)
    // A segurança entra na linha do tempo antes de mexer em qualquer arquivo:
    // se a volta parar no meio, o caminho de volta já está lá.
    const inserido = banco()
      .prepare(
        `INSERT INTO checkpoints (projeto_id, pasta, card_id, ref, commit_git, arvore, head, origem, descricao, criado_em)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'antes-de-voltar', ?, ?)`
      )
      .run(
        alvo.projeto_id,
        raiz,
        alvo.card_id,
        foto.ref,
        foto.commit,
        foto.arvore,
        foto.head,
        `${motivo} ao checkpoint #${alvo.id}`.slice(0, LIMITES_CHECKPOINT.descricao),
        agora()
      )
    const seguranca = checkpointPorId(Number(inserido.lastInsertRowid)) as Checkpoint
    const volta = await voltarPara(raiz, arvoreAlvo, atual).catch((erro: unknown) => {
      avisar(alvo.projeto_id)
      const recado = erro instanceof Error ? erro.message : 'erro inesperado'
      throw new ErroKanban(`A volta parou no meio (${recado}). O estado de antes está no checkpoint #${seguranca.id}.`)
    })
    const head = await commitAtual(raiz)
    return { seguranca, volta, commitsDepois: head !== null && head !== alvo.head }
  })

  const { seguranca } = resultado
  if (alvo.card_id) {
    registrarEventoExterno(
      alvo.card_id,
      'sessao',
      'voce',
      `Arquivos voltaram ao checkpoint #${alvo.id}. O estado de antes ficou no checkpoint #${seguranca.id}.`
    )
  }
  await limpar(alvo.projeto_id).catch(() => undefined)
  avisar(alvo.projeto_id)
  return { ...resultado.volta, seguranca, commitsDepois: resultado.commitsDepois }
}

/** git init na pasta do projeto (quem chama já pediu confirmação). */
export async function iniciarGitNoProjeto(projetoId: unknown): Promise<void> {
  if (typeof projetoId !== 'string') throw new ErroKanban('Projeto inválido')
  const projeto = projetoPorId(projetoId)
  if (!projeto) throw new ErroKanban('Projeto não encontrado')
  if (!existsSync(projeto.pasta)) throw new ErroKanban(`A pasta do projeto não existe mais: ${projeto.pasta}`)
  if (await raizDoRepo(projeto.pasta)) throw new ErroKanban(`${projeto.nome} já está num repositório git`)
  await iniciarRepo(projeto.pasta)
  avisar(projetoId)
}
