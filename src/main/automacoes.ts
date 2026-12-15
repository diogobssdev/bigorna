import { existsSync } from 'node:fs'
import { join } from 'node:path'
import {
  ACOES_AUTOMACAO,
  LIMITES_AUTOMACAO,
  LIMITES_CONTEXTO,
  QUEM_MOVEU,
  type AcaoAutomacao,
  type Automacao,
  type Autor,
  type Coluna,
  type Disparo,
  type EstadoDisparo,
  type NovaAutomacao,
  type QuemMoveu
} from '../shared/api'
import { banco } from './banco'
import { git } from './git'
import {
  ErroKanban,
  agora,
  coluna,
  comentarCard,
  lerCard,
  mudancas,
  projetoDoCard,
  projetoPorId,
  registrarEventoExterno,
  texto
} from './kanban'

/**
 * Automações "quando um card for para X, se..., então...". Só quem usa o app
 * cria regras (o MCP não tem ferramenta para isso). Cada disparo fica no
 * registro, começa pedindo confirmação e respeita um limite por dia. O
 * agente roda num Claude Code normal, com o modo de permissão do projeto:
 * a automação nunca aprova nada no lugar de ninguém.
 */

export interface Movimento {
  cardId: string
  de: Coluna
  para: Coluna
  autor: Autor
}

const avisar = (): boolean => mudancas.emit('automacoes')

interface LinhaAutomacao {
  id: string
  nome: string
  ligada: number
  coluna: string
  projeto_id: string | null
  quem: string
  acao: string
  alvo: string
  confirmar: number
  limite_dia: number
}

/** Meia-noite de hoje no fuso da máquina, em ISO. */
function inicioDeHoje(): string {
  const d = new Date()
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).toISOString()
}

function execucoesHoje(automacaoId: string): number {
  const linha = banco()
    .prepare("SELECT count(*) AS n FROM disparos WHERE automacao_id = ? AND estado = 'executado' AND criado_em >= ?")
    .get(automacaoId, inicioDeHoje()) as { n: number }
  return linha.n
}

function paraAutomacao(l: LinhaAutomacao): Automacao {
  return {
    id: l.id,
    nome: l.nome,
    ligada: l.ligada === 1,
    coluna: l.coluna as Coluna,
    projetoId: l.projeto_id,
    quem: l.quem as QuemMoveu,
    acao: l.acao as AcaoAutomacao,
    alvo: l.alvo,
    confirmar: l.confirmar === 1,
    limiteDia: l.limite_dia,
    hoje: execucoesHoje(l.id)
  }
}

export function listarAutomacoes(): Automacao[] {
  return (banco().prepare('SELECT * FROM automacoes ORDER BY criado_em').all() as unknown as LinhaAutomacao[]).map(paraAutomacao)
}

function automacaoOuErro(id: unknown): Automacao {
  if (typeof id !== 'string') throw new ErroKanban('Automação inválida')
  const linha = banco().prepare('SELECT * FROM automacoes WHERE id = ?').get(id) as LinhaAutomacao | undefined
  if (!linha) throw new ErroKanban('Automação não encontrada')
  return paraAutomacao(linha)
}

/** Tudo que chega do renderer passa por aqui, campo a campo. */
function validar(valor: unknown): NovaAutomacao {
  if (typeof valor !== 'object' || valor === null) throw new ErroKanban('Dados inválidos')
  const o = valor as Record<string, unknown>
  const nome = texto(o.nome, 'Nome', LIMITES_AUTOMACAO.nome, true).replace(/\s+/g, ' ')
  const projetoId = o.projetoId === null || o.projetoId === undefined || o.projetoId === '' ? null : o.projetoId
  if (projetoId !== null && !projetoPorId(projetoId as string)) throw new ErroKanban('Projeto não encontrado')
  if (!(QUEM_MOVEU as readonly unknown[]).includes(o.quem)) throw new ErroKanban('Condição "movido por" inválida')
  if (!(ACOES_AUTOMACAO as readonly unknown[]).includes(o.acao)) throw new ErroKanban('Ação inválida')
  const acao = o.acao as AcaoAutomacao
  let alvo: string
  if (acao === 'agente') {
    if (typeof o.alvo !== 'string' || !LIMITES_CONTEXTO.nomeArquivo.test(o.alvo)) {
      throw new ErroKanban('Nome de agente inválido (minúsculas, números e hífen)')
    }
    alvo = o.alvo
  } else {
    alvo = texto(o.alvo, 'Comentário', LIMITES_AUTOMACAO.comentario, true)
  }
  if (typeof o.confirmar !== 'boolean') throw new ErroKanban('Confirmação inválida')
  const [min, max] = LIMITES_AUTOMACAO.limiteDia
  if (typeof o.limiteDia !== 'number' || !Number.isInteger(o.limiteDia) || o.limiteDia < min || o.limiteDia > max) {
    throw new ErroKanban(`Limite por dia precisa ser de ${min} a ${max}`)
  }
  return {
    nome,
    coluna: coluna(o.coluna),
    projetoId: projetoId as string | null,
    quem: o.quem as QuemMoveu,
    acao,
    alvo,
    confirmar: o.confirmar,
    limiteDia: o.limiteDia
  }
}

export function criarAutomacao(valor: unknown): Automacao {
  const a = validar(valor)
  const id = `auto-${Date.now().toString(36)}`
  banco()
    .prepare(
      `INSERT INTO automacoes (id, nome, ligada, coluna, projeto_id, quem, acao, alvo, confirmar, limite_dia, criado_em)
       VALUES (?, ?, 1, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(id, a.nome, a.coluna, a.projetoId, a.quem, a.acao, a.alvo, a.confirmar ? 1 : 0, a.limiteDia, agora())
  avisar()
  return automacaoOuErro(id)
}

export function ligarAutomacao(id: unknown, ligada: unknown): void {
  automacaoOuErro(id)
  if (typeof ligada !== 'boolean') throw new ErroKanban('Valor inválido')
  banco().prepare('UPDATE automacoes SET ligada = ? WHERE id = ?').run(ligada ? 1 : 0, id as string)
  avisar()
}

export function removerAutomacao(id: unknown): void {
  automacaoOuErro(id)
  banco().prepare('DELETE FROM automacoes WHERE id = ?').run(id as string)
  avisar()
}

/* ───────────── disparos ───────────── */

export function listarDisparos(): Disparo[] {
  const linhas = banco()
    .prepare(
      `SELECT d.*, a.nome AS nome_automacao, c.titulo AS titulo_card
       FROM disparos d JOIN automacoes a ON a.id = d.automacao_id JOIN cards c ON c.id = d.card_id
       ORDER BY d.id DESC LIMIT ?`
    )
    .all(LIMITES_AUTOMACAO.registro) as {
    id: number
    automacao_id: string
    card_id: string
    estado: string
    detalhe: string
    criado_em: string
    nome_automacao: string
    titulo_card: string
  }[]
  return linhas.map((l) => ({
    id: l.id,
    automacaoId: l.automacao_id,
    nomeAutomacao: l.nome_automacao,
    cardId: l.card_id,
    tituloCard: l.titulo_card,
    estado: l.estado as EstadoDisparo,
    detalhe: l.detalhe,
    criadoEm: l.criado_em
  }))
}

function marcar(disparoId: number, estado: EstadoDisparo, detalhe: string): void {
  banco()
    .prepare('UPDATE disparos SET estado = ?, detalhe = ?, resolvido_em = ? WHERE id = ?')
    .run(estado, detalhe, agora(), disparoId)
}

/**
 * Pedidos de agente já aprovados, esperando a aba do terminal abrir. Cada um
 * vale uma vez: o renderer não consegue repetir um disparo nem inventar outro.
 */
const pedidosDeAgente = new Map<number, { cardId: string; prompt: string }>()

export function consumirPedidoDeAgente(disparoId: unknown, cardId: string | null): string | null {
  if (typeof disparoId !== 'number') return null
  const pedido = pedidosDeAgente.get(disparoId)
  if (!pedido || pedido.cardId !== cardId) return null
  pedidosDeAgente.delete(disparoId)
  return pedido.prompt
}

/**
 * O agente precisa estar onde a sessão abre. Com worktree, a sessão abre no
 * worktree do card, que só tem o que foi commitado: um agente salvo e não
 * commitado existe na pasta do projeto, mas não lá.
 */
async function faltaAgente(cardId: string, agente: string): Promise<string | null> {
  const projeto = projetoDoCard(cardId)
  if (!projeto) return 'O card não tem projeto: o agente mora na pasta do projeto'
  const relativo = `.claude/agents/${agente}.md`
  if (!projeto.worktree) {
    return existsSync(join(projeto.pasta, relativo)) ? null : `Agente ${agente} não existe em ${projeto.nome}/.claude/agents`
  }
  const worktree = lerCard(cardId)?.card.worktree
  if (worktree && existsSync(worktree)) {
    return existsSync(join(worktree, relativo)) ? null : `Agente ${agente} não está no worktree do card: commite ${relativo}`
  }
  try {
    await git(projeto.pasta, ['ls-files', '--error-unmatch', '--', relativo])
    return null
  } catch {
    return `Agente ${agente} não está commitado em ${projeto.nome}, e o worktree do card só leva o que foi commitado`
  }
}

/** Disparos sendo executados agora: um clique duplo não roda o agente duas vezes. */
const emExecucao = new Set<number>()

async function executar(disparoId: number, a: Automacao, cardId: string): Promise<void> {
  if (a.hoje >= a.limiteDia) {
    marcar(disparoId, 'limite', `Limite de ${a.limiteDia} por dia atingido`)
    return
  }
  if (a.acao === 'comentar') {
    comentarCard(cardId, a.alvo, 'sistema')
    marcar(disparoId, 'executado', 'Comentou no card')
    return
  }
  const falta = await faltaAgente(cardId, a.alvo)
  if (falta) {
    marcar(disparoId, 'erro', falta)
    return
  }
  pedidosDeAgente.set(disparoId, {
    cardId,
    prompt:
      `Use o subagente ${a.alvo} para trabalhar no card ${cardId} da Bigorna (automação "${a.nome}"). ` +
      'Leia o card com a ferramenta contexto_do_card do MCP bigorna. Não mova o card de coluna. ' +
      'No fim, registre o resultado como comentário no card com comentar_card.'
  })
  marcar(disparoId, 'executado', `Abriu o Claude Code com o agente ${a.alvo}`)
  registrarEventoExterno(cardId, 'sessao', 'sistema', `Automação "${a.nome}": rodando o agente ${a.alvo}`)
  mudancas.emit('automacao-abrir', cardId, disparoId)
}

function disparoPendente(disparoId: unknown): { id: number; automacao: Automacao; cardId: string } {
  if (typeof disparoId !== 'number' || !Number.isInteger(disparoId)) throw new ErroKanban('Disparo inválido')
  const linha = banco().prepare('SELECT * FROM disparos WHERE id = ?').get(disparoId) as
    | { id: number; automacao_id: string; card_id: string; estado: string }
    | undefined
  if (!linha) throw new ErroKanban('Disparo não encontrado')
  if (linha.estado !== 'pendente') throw new ErroKanban('Este disparo já foi respondido')
  return { id: linha.id, automacao: automacaoOuErro(linha.automacao_id), cardId: linha.card_id }
}

async function executarUmaVez(disparoId: number, a: Automacao, cardId: string): Promise<void> {
  if (emExecucao.has(disparoId)) return
  emExecucao.add(disparoId)
  try {
    await executar(disparoId, a, cardId)
  } catch (erro) {
    marcar(disparoId, 'erro', erro instanceof Error ? erro.message : 'Falhou')
  } finally {
    emExecucao.delete(disparoId)
    avisar()
  }
}

export async function confirmarDisparo(disparoId: unknown): Promise<void> {
  const d = disparoPendente(disparoId)
  if (emExecucao.has(d.id)) throw new ErroKanban('Este disparo já está rodando')
  await executarUmaVez(d.id, d.automacao, d.cardId)
}

export function recusarDisparo(disparoId: unknown): void {
  const d = disparoPendente(disparoId)
  if (emExecucao.has(d.id)) throw new ErroKanban('Este disparo já está rodando')
  marcar(d.id, 'recusado', 'Você disse agora não')
  avisar()
}

function combina(a: Automacao, m: Movimento): boolean {
  if (!a.ligada || a.coluna !== m.para) return false
  if (a.quem !== 'qualquer' && a.quem !== m.autor) return false
  if (a.projetoId && lerCard(m.cardId)?.card.projetoId !== a.projetoId) return false
  return true
}

/** Card mudou de coluna: cria um disparo para cada regra que combina. */
export function aoMoverCard(m: Movimento): void {
  let mudou = false
  for (const a of listarAutomacoes()) {
    if (!combina(a, m)) continue
    // O mesmo card esperando resposta da mesma regra não ganha outro pedido.
    const jaEspera = banco()
      .prepare("SELECT 1 FROM disparos WHERE automacao_id = ? AND card_id = ? AND estado = 'pendente'")
      .get(a.id, m.cardId)
    if (jaEspera) continue
    const { id } = banco()
      .prepare('INSERT INTO disparos (automacao_id, card_id, estado, criado_em) VALUES (?, ?, ?, ?) RETURNING id')
      .get(a.id, m.cardId, 'pendente', agora()) as { id: number }
    if (!a.confirmar) void executarUmaVez(id, a, m.cardId)
    mudou = true
  }
  if (mudou) avisar()
}

export function iniciarAutomacoes(): void {
  mudancas.on('movido', (m: Movimento) => {
    try {
      aoMoverCard(m)
    } catch (erro) {
      // Uma regra com problema nunca pode quebrar o movimento do card.
      console.error('[bigorna] automação falhou:', erro)
    }
  })
}
