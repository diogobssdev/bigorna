import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { Notification } from 'electron'
import { janelaPrincipal } from './janela'
import {
  ACOES_AUTOMACAO,
  FORMATO_HORA,
  GATILHOS,
  ICONES_BOT,
  LIMITES_AUTOMACAO,
  LIMITES_CONTEXTO,
  QUEM_MOVEU,
  type AbaDeDisparo,
  type AcaoAutomacao,
  type Automacao,
  type Autor,
  type Coluna,
  type Disparo,
  type EstadoDisparo,
  type Gatilho,
  type IconeBot,
  type NovaAutomacao,
  type Projeto,
  type QuemMoveu
} from '../shared/api'
import { recadoDasTarefas } from '../shared/tarefas'
import { banco } from './banco'
import { git } from './git'
import {
  ErroKanban,
  agora,
  coluna,
  comentarCard,
  lerCard,
  listarCards,
  mudancas,
  projetoDoCard,
  projetoPorId,
  registrarEventoExterno,
  texto
} from './kanban'

/**
 * Bots: "quando..., então...". Só quem usa o app cria bots (o MCP não tem
 * ferramenta para isso). Cada disparo fica no registro e respeita um limite
 * por dia. Agente e comando rodam num terminal visível, com o modo de
 * permissão do projeto; comando pede o seu sim toda vez. Nada roda escondido.
 */

export interface Movimento {
  cardId: string
  de: Coluna
  para: Coluna
  autor: Autor
}

/** Onde o disparo aconteceu: o card que andou, ou o projeto que abriu. */
interface Contexto {
  cardId: string | null
  projetoId: string | null
}

const avisar = (): boolean => mudancas.emit('automacoes')

interface LinhaAutomacao {
  id: string
  nome: string
  icone: string
  ligada: number
  gatilho: string
  coluna: string | null
  hora: string | null
  dias_uteis: number
  projeto_id: string | null
  quem: string
  acao: string
  alvo: string
  confirmar: number
  limite_dia: number
  armado_em: string | null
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

function ultimoDisparo(automacaoId: string): Automacao['ultimo'] {
  const l = banco()
    .prepare('SELECT estado, criado_em, detalhe FROM disparos WHERE automacao_id = ? ORDER BY id DESC LIMIT 1')
    .get(automacaoId) as { estado: string; criado_em: string; detalhe: string } | undefined
  return l ? { estado: l.estado as EstadoDisparo, criadoEm: l.criado_em, detalhe: l.detalhe } : null
}

function paraAutomacao(l: LinhaAutomacao): Automacao {
  return {
    id: l.id,
    nome: l.nome,
    icone: (ICONES_BOT as readonly string[]).includes(l.icone) ? (l.icone as IconeBot) : 'raio',
    ligada: l.ligada === 1,
    gatilho: l.gatilho as Gatilho,
    coluna: l.coluna as Coluna | null,
    hora: l.hora,
    diasUteis: l.dias_uteis === 1,
    projetoId: l.projeto_id,
    quem: l.quem as QuemMoveu,
    acao: l.acao as AcaoAutomacao,
    alvo: l.alvo,
    confirmar: l.confirmar === 1,
    limiteDia: l.limite_dia,
    hoje: execucoesHoje(l.id),
    ultimo: ultimoDisparo(l.id)
  }
}

function linhas(): LinhaAutomacao[] {
  return banco().prepare('SELECT * FROM automacoes ORDER BY criado_em').all() as unknown as LinhaAutomacao[]
}

export function listarAutomacoes(): Automacao[] {
  return linhas().map(paraAutomacao)
}

function linhaOuErro(id: unknown): LinhaAutomacao {
  if (typeof id !== 'string') throw new ErroKanban('Automação inválida')
  const linha = banco().prepare('SELECT * FROM automacoes WHERE id = ?').get(id) as LinhaAutomacao | undefined
  if (!linha) throw new ErroKanban('Automação não encontrada')
  return linha
}

const automacaoOuErro = (id: unknown): Automacao => paraAutomacao(linhaOuErro(id))

/** Tudo que chega do renderer passa por aqui, campo a campo, e as combinações também. */
function validar(valor: unknown): NovaAutomacao {
  if (typeof valor !== 'object' || valor === null) throw new ErroKanban('Dados inválidos')
  const o = valor as Record<string, unknown>
  const nome = texto(o.nome, 'Nome', LIMITES_AUTOMACAO.nome, true).replace(/\s+/g, ' ')
  if (!(ICONES_BOT as readonly unknown[]).includes(o.icone)) throw new ErroKanban('Ícone inválido')
  if (!(GATILHOS as readonly unknown[]).includes(o.gatilho)) throw new ErroKanban('Gatilho inválido')
  if (!(ACOES_AUTOMACAO as readonly unknown[]).includes(o.acao)) throw new ErroKanban('Ação inválida')
  const gatilho = o.gatilho as Gatilho
  const acao = o.acao as AcaoAutomacao

  const projetoId = o.projetoId === null || o.projetoId === undefined || o.projetoId === '' ? null : o.projetoId
  if (projetoId !== null && (typeof projetoId !== 'string' || !projetoPorId(projetoId))) throw new ErroKanban('Projeto não encontrado')

  let colunaDe: Coluna | null = null
  let quem: QuemMoveu = 'qualquer'
  let hora: string | null = null
  let diasUteis = false
  if (gatilho === 'movido') {
    colunaDe = coluna(o.coluna)
    if (!(QUEM_MOVEU as readonly unknown[]).includes(o.quem)) throw new ErroKanban('Condição "movido por" inválida')
    quem = o.quem as QuemMoveu
  } else if (gatilho === 'horario') {
    if (typeof o.hora !== 'string' || !FORMATO_HORA.test(o.hora)) throw new ErroKanban('Horário inválido (use HH:MM)')
    hora = o.hora
    if (typeof o.diasUteis !== 'boolean') throw new ErroKanban('Dias úteis inválido')
    diasUteis = o.diasUteis
  }

  let alvo = ''
  if (acao === 'comentar') {
    if (gatilho !== 'movido') throw new ErroKanban('Comentar precisa de um card: use o gatilho "ao mover um card"')
    alvo = texto(o.alvo, 'Comentário', LIMITES_AUTOMACAO.comentario, true)
  } else if (acao === 'agente') {
    if (typeof o.alvo !== 'string' || !LIMITES_CONTEXTO.nomeArquivo.test(o.alvo)) {
      throw new ErroKanban('Nome de agente inválido (minúsculas, números e hífen)')
    }
    alvo = o.alvo
  } else if (acao === 'comando') {
    alvo = texto(o.alvo, 'Comando', LIMITES_AUTOMACAO.comando, true)
    // Uma linha só, sem caractere de controle: o que você vê na confirmação é o que roda.
    // eslint-disable-next-line no-control-regex
    if (/[\u0000-\u001f\u007f]/.test(alvo)) throw new ErroKanban('O comando precisa ser uma linha só')
  }
  // No horário não há card nem projeto aberto: agente e comando precisam saber onde rodar.
  if (gatilho === 'horario' && (acao === 'agente' || acao === 'comando') && !projetoId) {
    throw new ErroKanban('No horário, escolha o projeto onde o bot vai rodar')
  }

  if (typeof o.confirmar !== 'boolean') throw new ErroKanban('Confirmação inválida')
  const [min, max] = LIMITES_AUTOMACAO.limiteDia
  if (typeof o.limiteDia !== 'number' || !Number.isInteger(o.limiteDia) || o.limiteDia < min || o.limiteDia > max) {
    throw new ErroKanban(`Limite por dia precisa ser de ${min} a ${max}`)
  }
  return {
    nome,
    icone: o.icone as IconeBot,
    gatilho,
    coluna: colunaDe,
    hora,
    diasUteis,
    projetoId: projetoId as string | null,
    quem,
    acao,
    alvo,
    // Comando mexe na máquina: o sim é obrigatório, sempre.
    confirmar: acao === 'comando' ? true : o.confirmar,
    limiteDia: o.limiteDia
  }
}

const valores = (a: NovaAutomacao): (string | number | null)[] => [
  a.nome,
  a.icone,
  a.gatilho,
  a.coluna,
  a.hora,
  a.diasUteis ? 1 : 0,
  a.projetoId,
  a.quem,
  a.acao,
  a.alvo,
  a.confirmar ? 1 : 0,
  a.limiteDia
]

export function criarAutomacao(valor: unknown): Automacao {
  const a = validar(valor)
  const id = `auto-${Date.now().toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`
  const momento = agora()
  banco()
    .prepare(
      `INSERT INTO automacoes (nome, icone, gatilho, coluna, hora, dias_uteis, projeto_id, quem, acao, alvo, confirmar, limite_dia,
         id, ligada, criado_em, armado_em)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`
    )
    .run(...valores(a), id, momento, momento)
  avisar()
  return automacaoOuErro(id)
}

/** Ajustar um bot (vindo de um modelo, por exemplo). Rearma o horário a partir de agora. */
export function editarAutomacao(id: unknown, valor: unknown): Automacao {
  const linha = linhaOuErro(id)
  const a = validar(valor)
  banco()
    .prepare(
      `UPDATE automacoes SET nome = ?, icone = ?, gatilho = ?, coluna = ?, hora = ?, dias_uteis = ?, projeto_id = ?, quem = ?,
         acao = ?, alvo = ?, confirmar = ?, limite_dia = ?, armado_em = ? WHERE id = ?`
    )
    .run(...valores(a), agora(), linha.id)
  avisar()
  return automacaoOuErro(linha.id)
}

export function ligarAutomacao(id: unknown, ligada: unknown): void {
  const linha = linhaOuErro(id)
  if (typeof ligada !== 'boolean') throw new ErroKanban('Valor inválido')
  // Religar não cobra o horário que passou enquanto estava desligado.
  banco()
    .prepare('UPDATE automacoes SET ligada = ?, armado_em = CASE WHEN ? = 1 THEN ? ELSE armado_em END WHERE id = ?')
    .run(ligada ? 1 : 0, ligada ? 1 : 0, agora(), linha.id)
  avisar()
}

export function removerAutomacao(id: unknown): void {
  const linha = linhaOuErro(id)
  banco().prepare('DELETE FROM automacoes WHERE id = ?').run(linha.id)
  avisar()
}

/* ───────────── disparos ───────────── */

export function listarDisparos(): Disparo[] {
  const linhas = banco()
    .prepare(
      `SELECT d.*, a.nome AS nome_automacao, c.titulo AS titulo_card
       FROM disparos d JOIN automacoes a ON a.id = d.automacao_id LEFT JOIN cards c ON c.id = d.card_id
       ORDER BY d.id DESC LIMIT ?`
    )
    .all(LIMITES_AUTOMACAO.registro) as {
    id: number
    automacao_id: string
    card_id: string | null
    projeto_id: string | null
    estado: string
    detalhe: string
    mensagem: string
    criado_em: string
    nome_automacao: string
    titulo_card: string | null
  }[]
  return linhas.map((l) => ({
    id: l.id,
    automacaoId: l.automacao_id,
    nomeAutomacao: l.nome_automacao,
    cardId: l.card_id,
    tituloCard: l.titulo_card,
    projetoId: l.projeto_id,
    estado: l.estado as EstadoDisparo,
    detalhe: l.detalhe,
    mensagem: l.mensagem,
    criadoEm: l.criado_em
  }))
}

function marcar(disparoId: number, estado: EstadoDisparo, detalhe: string, mensagem?: string): void {
  banco()
    .prepare('UPDATE disparos SET estado = ?, detalhe = ?, mensagem = coalesce(?, mensagem), resolvido_em = ? WHERE id = ?')
    .run(estado, detalhe, mensagem ?? null, agora(), disparoId)
}

/**
 * Pedidos já aprovados, esperando a aba do terminal abrir. Cada um vale uma
 * vez e só para a aba certa (mesmo card ou mesmo projeto): o renderer não
 * consegue repetir um disparo nem inventar outro.
 */
const pedidos = new Map<number, { cardId: string | null; projetoId: string | null; tipo: 'agente' | 'comando'; texto: string }>()

export function consumirPedido(
  disparoId: unknown,
  cardId: string | null,
  projetoId: string | null
): { tipo: 'agente' | 'comando'; texto: string } | null {
  if (typeof disparoId !== 'number') return null
  const pedido = pedidos.get(disparoId)
  if (!pedido) return null
  const mesmoLugar = pedido.cardId ? pedido.cardId === cardId : pedido.projetoId === projetoId && cardId === null
  if (!mesmoLugar) return null
  pedidos.delete(disparoId)
  return { tipo: pedido.tipo, texto: pedido.texto }
}

/**
 * O agente precisa estar onde a sessão abre. Com worktree, a sessão abre no
 * worktree do card, que só tem o que foi commitado: um agente salvo e não
 * commitado existe na pasta do projeto, mas não lá.
 */
async function faltaAgente(cardId: string | null, projeto: Projeto, agente: string): Promise<string | null> {
  const relativo = `.claude/agents/${agente}.md`
  if (!cardId || !projeto.worktree) {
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

/** Onde agente e comando rodam: o projeto do card, senão o do bot, senão o que abriu. */
function projetoDoDisparo(a: Automacao, ctx: Contexto): Projeto | null {
  if (ctx.cardId) return projetoDoCard(ctx.cardId)
  const id = a.projetoId ?? ctx.projetoId
  return id ? projetoPorId(id) : null
}

function notificar(titulo: string, corpo: string): void {
  if (!Notification.isSupported()) return
  const aviso = new Notification({ title: titulo, body: corpo, silent: false })
  aviso.on('click', () => {
    const janela = janelaPrincipal()
    if (!janela) return
    if (janela.isMinimized()) janela.restore()
    janela.focus()
  })
  aviso.show()
}

/** Disparos sendo executados agora: um clique duplo não roda nada duas vezes. */
const emExecucao = new Set<number>()

async function executar(disparoId: number, a: Automacao, ctx: Contexto): Promise<void> {
  if (a.hoje >= a.limiteDia) {
    marcar(disparoId, 'limite', `Limite de ${a.limiteDia} por dia atingido`)
    return
  }

  if (a.acao === 'tarefas') {
    const recado = recadoDasTarefas(listarCards(), a.projetoId ?? ctx.projetoId)
    marcar(disparoId, 'executado', recado.resumo, recado.texto)
    notificar(a.nome, `${recado.resumo}\n${recado.texto.split('\n')[0] ?? ''}`)
    return
  }

  if (a.acao === 'comentar') {
    if (!ctx.cardId) throw new ErroKanban('Comentar precisa de um card')
    comentarCard(ctx.cardId, a.alvo, 'sistema')
    marcar(disparoId, 'executado', 'Comentou no card')
    return
  }

  const projeto = projetoDoDisparo(a, ctx)
  if (!projeto) {
    marcar(disparoId, 'erro', ctx.cardId ? 'O card não tem projeto: não sei em que pasta rodar' : 'Sem projeto para rodar')
    return
  }
  if (!existsSync(projeto.pasta)) {
    marcar(disparoId, 'erro', `A pasta de ${projeto.nome} não existe mais`)
    return
  }
  // Aba do card quando houve card; senão, aba do projeto.
  const aba: AbaDeDisparo = { disparoId, cardId: ctx.cardId, projetoId: ctx.cardId ? null : projeto.id, tipo: a.acao }

  if (a.acao === 'agente') {
    const falta = await faltaAgente(ctx.cardId, projeto, a.alvo)
    if (falta) {
      marcar(disparoId, 'erro', falta)
      return
    }
    const onde = ctx.cardId
      ? `para trabalhar no card ${ctx.cardId} da Bigorna (automação "${a.nome}"). Leia o card com a ferramenta contexto_do_card do MCP bigorna. Não mova o card de coluna. No fim, registre o resultado como comentário no card com comentar_card.`
      : `no projeto ${projeto.nome} (automação "${a.nome}"). Se precisar do Sprint, use listar_cards do MCP bigorna. Não mova cards de coluna.`
    pedidos.set(disparoId, { cardId: ctx.cardId, projetoId: aba.projetoId, tipo: 'agente', texto: `Use o subagente ${a.alvo} ${onde}` })
    marcar(disparoId, 'executado', `Abriu o Claude Code com o agente ${a.alvo} em ${projeto.nome}`)
    if (ctx.cardId) registrarEventoExterno(ctx.cardId, 'sessao', 'sistema', `Automação "${a.nome}": rodando o agente ${a.alvo}`)
  } else {
    pedidos.set(disparoId, { cardId: ctx.cardId, projetoId: aba.projetoId, tipo: 'comando', texto: a.alvo })
    marcar(disparoId, 'executado', `Rodou o comando num terminal de ${projeto.nome}`)
  }
  mudancas.emit('automacao-abrir', aba)
}

function disparoPendente(disparoId: unknown): { id: number; automacao: Automacao; ctx: Contexto } {
  if (typeof disparoId !== 'number' || !Number.isInteger(disparoId)) throw new ErroKanban('Disparo inválido')
  const linha = banco().prepare('SELECT * FROM disparos WHERE id = ?').get(disparoId) as
    | { id: number; automacao_id: string; card_id: string | null; projeto_id: string | null; estado: string }
    | undefined
  if (!linha) throw new ErroKanban('Disparo não encontrado')
  if (linha.estado !== 'pendente') throw new ErroKanban('Este disparo já foi respondido')
  return { id: linha.id, automacao: automacaoOuErro(linha.automacao_id), ctx: { cardId: linha.card_id, projetoId: linha.projeto_id } }
}

async function executarUmaVez(disparoId: number, a: Automacao, ctx: Contexto): Promise<void> {
  if (emExecucao.has(disparoId)) return
  emExecucao.add(disparoId)
  try {
    await executar(disparoId, a, ctx)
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
  await executarUmaVez(d.id, d.automacao, d.ctx)
}

export function recusarDisparo(disparoId: unknown): void {
  const d = disparoPendente(disparoId)
  if (emExecucao.has(d.id)) throw new ErroKanban('Este disparo já está rodando')
  marcar(d.id, 'recusado', 'Você disse agora não')
  avisar()
}

/** Cria o disparo e, se o bot não pede confirmação, já roda. Devolve se criou. */
function disparar(a: Automacao, ctx: Contexto): boolean {
  const projetoId = ctx.projetoId ?? (ctx.cardId ? (lerCard(ctx.cardId)?.card.projetoId ?? null) : null)
  // Comando mostra na confirmação exatamente o que vai rodar.
  const mensagem = a.acao === 'comando' ? a.alvo : ''
  const { id } = banco()
    .prepare(
      'INSERT INTO disparos (automacao_id, card_id, projeto_id, estado, mensagem, criado_em) VALUES (?, ?, ?, ?, ?, ?) RETURNING id'
    )
    .get(a.id, ctx.cardId, projetoId, 'pendente', mensagem, agora()) as { id: number }
  if (!a.confirmar) void executarUmaVez(id, a, { cardId: ctx.cardId, projetoId })
  return true
}

/* ───────────── gatilhos ───────────── */

function combinaMovimento(a: Automacao, m: Movimento): boolean {
  if (!a.ligada || a.gatilho !== 'movido' || a.coluna !== m.para) return false
  if (a.quem !== 'qualquer' && a.quem !== m.autor) return false
  if (a.projetoId && lerCard(m.cardId)?.card.projetoId !== a.projetoId) return false
  return true
}

/** Card mudou de coluna: um disparo para cada bot que combina. */
export function aoMoverCard(m: Movimento): void {
  let mudou = false
  for (const a of listarAutomacoes()) {
    if (!combinaMovimento(a, m)) continue
    // O mesmo card esperando resposta do mesmo bot não ganha outro pedido.
    const jaEspera = banco()
      .prepare("SELECT 1 FROM disparos WHERE automacao_id = ? AND card_id = ? AND estado = 'pendente'")
      .get(a.id, m.cardId)
    if (jaEspera) continue
    mudou = disparar(a, { cardId: m.cardId, projetoId: null }) || mudou
  }
  if (mudou) avisar()
}

/** Um terminal abriu num projeto: cada bot "ao abrir" roda uma vez por dia e por projeto. */
export function aoAbrirProjeto(projetoId: string): void {
  let mudou = false
  for (const a of listarAutomacoes()) {
    if (!a.ligada || a.gatilho !== 'abrir-projeto') continue
    if (a.projetoId && a.projetoId !== projetoId) continue
    const jaHoje = banco()
      .prepare('SELECT 1 FROM disparos WHERE automacao_id = ? AND projeto_id = ? AND criado_em >= ?')
      .get(a.id, projetoId, inicioDeHoje())
    if (jaHoje) continue
    mudou = disparar(a, { cardId: null, projetoId }) || mudou
  }
  if (mudou) avisar()
}

/**
 * Bots de horário: o relógio confere a cada 30 s. Se o app abriu depois da
 * hora, o bot ainda roda naquele dia (uma vez). Bot criado, editado ou
 * religado depois da hora espera o dia seguinte.
 */
export function verificarHorarios(agoraData = new Date()): void {
  const dia = agoraData.getDay()
  let mudou = false
  for (const linha of linhas()) {
    if (linha.ligada !== 1 || linha.gatilho !== 'horario' || !linha.hora) continue
    if (linha.dias_uteis === 1 && (dia === 0 || dia === 6)) continue
    const [h, m] = linha.hora.split(':').map(Number)
    const marcado = new Date(agoraData.getFullYear(), agoraData.getMonth(), agoraData.getDate(), h, m)
    if (agoraData < marcado) continue
    if (linha.armado_em && new Date(linha.armado_em) > marcado) continue
    const jaHoje = banco()
      .prepare('SELECT 1 FROM disparos WHERE automacao_id = ? AND criado_em >= ?')
      .get(linha.id, inicioDeHoje())
    if (jaHoje) continue
    mudou = disparar(paraAutomacao(linha), { cardId: null, projetoId: linha.projeto_id }) || mudou
  }
  if (mudou) avisar()
}

/** Um bot com problema nunca pode quebrar o movimento do card nem o terminal. */
function protegido<T extends unknown[]>(trabalho: (...args: T) => void): (...args: T) => void {
  return (...args) => {
    try {
      trabalho(...args)
    } catch (erro) {
      console.error('[bigorna] automação falhou:', erro)
    }
  }
}

let relogio: NodeJS.Timeout | null = null

export function iniciarAutomacoes(): void {
  mudancas.on('movido', protegido(aoMoverCard))
  mudancas.on('projeto-aberto', protegido(aoAbrirProjeto))
  const conferir = protegido(() => verificarHorarios())
  // Espera a janela abrir antes do primeiro aviso.
  setTimeout(conferir, 5_000)
  relogio ??= setInterval(conferir, 30_000)
}
