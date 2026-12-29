import { randomUUID } from 'node:crypto'
import {
  COLUNAS,
  DURACOES_SPRINT,
  LIMITES_SPRINT,
  PONTOS_TAMANHO,
  TODOS_OS_PROJETOS,
  type Autor,
  type Card,
  type Coluna,
  type DiaMetrica,
  type MetricasSprint,
  type NovoSprint,
  type OrigemCard,
  type PontoBurndown,
  type RecorteSprint,
  type SemanaMetrica,
  type Sprint,
  type TempoNaColuna
} from '../shared/api'
import { banco, transacao } from './banco'
import { ErroKanban, agora, listarCards, projetoPorId } from './kanban'

/**
 * Métricas do Sprint, recalculadas a cada leitura a partir do que já existe:
 * a data de criação dos cards e os eventos "criado" e "movido" (que guardam
 * autor, hora e as colunas de origem e destino). Nada novo é gravado por card.
 * Dias são os do relógio da máquina, como no Kanban.
 */

const DIA_MS = 24 * 60 * 60 * 1000
const ANDAMENTO: readonly Coluna[] = ['Em progresso', 'Em revisão']

/* ───────────── datas locais ───────────── */

function diaLocal(data: Date): string {
  const m = String(data.getMonth() + 1).padStart(2, '0')
  const d = String(data.getDate()).padStart(2, '0')
  return `${data.getFullYear()}-${m}-${d}`
}

/** Meia-noite local do dia AAAA-MM-DD. */
function meiaNoite(dia: string): Date {
  const [a, m, d] = dia.split('-').map(Number)
  return new Date(a, m - 1, d)
}

function somarDias(dia: string, n: number): string {
  const data = meiaNoite(dia)
  data.setDate(data.getDate() + n)
  return diaLocal(data)
}

/** Segunda-feira da semana do dia. */
function segunda(dia: string): string {
  const semana = meiaNoite(dia).getDay()
  return somarDias(dia, semana === 0 ? -6 : 1 - semana)
}

/** Fim do dia (exclusivo), sem passar de agora: o dia de hoje vale até este instante. */
function fimDoDia(dia: string, agoraMs: number): number {
  return Math.min(meiaNoite(somarDias(dia, 1)).getTime(), agoraMs)
}

/* ───────────── sprint ───────────── */

interface LinhaSprint {
  id: string
  nome: string
  inicio: string
  fim: string
  projeto_id: string | null
}

/** O recorte que chegou do renderer: "todos", um projeto que existe, ou null (sem projeto). */
export function lerRecorte(valor: unknown): RecorteSprint {
  if (valor === null || valor === TODOS_OS_PROJETOS) return valor
  if (typeof valor === 'string' && projetoPorId(valor)) return valor
  throw new ErroKanban('Projeto não encontrado')
}

/** Só um projeto tem ciclo próprio; "todos" e "sem projeto" usam o geral. */
const projetoDoRecorte = (recorte: RecorteSprint): string | null => (recorte === TODOS_OS_PROJETOS ? null : recorte)

function sprintPadrao(hoje: string): Sprint {
  const inicio = segunda(hoje)
  return { id: 'padrao', nome: 'Sprint atual', inicio, fim: somarDias(inicio, 13), projetoId: null }
}

/** O último sprint do projeto; se ele nunca teve um, o geral. */
export function sprintAtual(recorte: RecorteSprint, hoje = diaLocal(new Date())): Sprint {
  const linha = banco()
    .prepare(
      `SELECT id, nome, inicio, fim, projeto_id FROM sprints WHERE projeto_id IS ? OR projeto_id IS NULL
       ORDER BY projeto_id IS NULL, inicio DESC, criado_em DESC LIMIT 1`
    )
    .get(projetoDoRecorte(recorte)) as LinhaSprint | undefined
  if (!linha) return sprintPadrao(hoje)
  return { id: linha.id, nome: linha.nome, inicio: linha.inicio, fim: linha.fim, projetoId: linha.projeto_id }
}

/**
 * Começa um sprint hoje. Um anterior do mesmo projeto ainda aberto termina
 * ontem (ou some, se começou hoje); os dos outros projetos não mudam.
 */
export function novoSprint(entrada: unknown, recorte: RecorteSprint): Sprint {
  if (typeof entrada !== 'object' || entrada === null) throw new ErroKanban('Dados inválidos')
  const { nome, duracaoDias } = entrada as Partial<NovoSprint>
  if (typeof duracaoDias !== 'number' || !(DURACOES_SPRINT as readonly number[]).includes(duracaoDias)) {
    throw new ErroKanban('Duração de sprint inválida')
  }
  if (nome !== undefined && typeof nome !== 'string') throw new ErroKanban('Nome inválido')
  const limpo = (nome ?? '').trim().slice(0, LIMITES_SPRINT.nome)
  const hoje = diaLocal(new Date())
  const ontem = somarDias(hoje, -1)
  const projetoId = projetoDoRecorte(recorte)

  return transacao(() => {
    const total = (banco().prepare('SELECT count(*) AS n FROM sprints WHERE projeto_id IS ?').get(projetoId) as { n: number }).n
    banco().prepare('DELETE FROM sprints WHERE inicio >= ? AND projeto_id IS ?').run(hoje, projetoId)
    banco().prepare('UPDATE sprints SET fim = ? WHERE fim >= ? AND projeto_id IS ?').run(ontem, hoje, projetoId)
    const sprint: Sprint = {
      id: randomUUID(),
      nome: limpo || `Sprint ${total + 1}`,
      inicio: hoje,
      fim: somarDias(hoje, duracaoDias - 1),
      projetoId
    }
    banco()
      .prepare('INSERT INTO sprints (id, nome, inicio, fim, criado_em, projeto_id) VALUES (?, ?, ?, ?, ?, ?)')
      .run(sprint.id, sprint.nome, sprint.inicio, sprint.fim, agora(), projetoId)
    return sprint
  })
}

/* ───────────── linha do tempo de cada card ───────────── */

interface LinhaEvento {
  card_id: string
  tipo: 'criado' | 'movido'
  autor: Autor
  texto: string
  criado_em: string
}

interface Passagem {
  coluna: Coluna
  desde: number
}

interface Historia {
  card: Card
  autor: Autor
  criado: number
  passagens: Passagem[]
  /** Instantes em que o card chegou em Feito. */
  forjado: number[]
}

const ehColuna = (valor: string): valor is Coluna => (COLUNAS as readonly string[]).includes(valor)

/** "Movido para Em revisão (de Em progresso)" ou "Forjado (de Em revisão)", como kanban.ts grava. */
function lerMovimento(texto: string): { de: Coluna; para: Coluna } | null {
  const achado = /^(?:Forjado|Movido para (.+?)) \(de (.+)\)$/.exec(texto)
  if (!achado) return null
  const para = achado[1] ?? 'Feito'
  const de = achado[2]
  return ehColuna(para) && ehColuna(de) ? { de, para } : null
}

function historias(recorte: RecorteSprint): Historia[] {
  const eventos = banco()
    .prepare("SELECT card_id, tipo, autor, texto, criado_em FROM eventos WHERE tipo IN ('criado', 'movido') ORDER BY id")
    .all() as unknown as LinhaEvento[]
  const porCard = new Map<string, LinhaEvento[]>()
  for (const e of eventos) {
    const lista = porCard.get(e.card_id)
    if (lista) lista.push(e)
    else porCard.set(e.card_id, [e])
  }

  const cards = listarCards().filter((c) => recorte === TODOS_OS_PROJETOS || c.projetoId === recorte)
  return cards.map((card) => {
    const proprios = porCard.get(card.id) ?? []
    const criado = Date.parse(card.criadoEm)
    const movimentos = proprios
      .filter((e) => e.tipo === 'movido')
      .map((e) => ({ momento: Date.parse(e.criado_em), ...lerMovimento(e.texto) }))
      .filter((m): m is { momento: number; de: Coluna; para: Coluna } => m.de !== undefined && m.para !== undefined)
    // A coluna em que nasceu é a origem do primeiro movimento (ou a de agora, se nunca andou).
    const passagens: Passagem[] = [{ coluna: movimentos[0]?.de ?? card.coluna, desde: criado }]
    for (const m of movimentos) passagens.push({ coluna: m.para, desde: Math.max(m.momento, criado) })
    return {
      card,
      autor: proprios.find((e) => e.tipo === 'criado')?.autor ?? 'voce',
      criado,
      passagens,
      forjado: movimentos.filter((m) => m.para === 'Feito').map((m) => m.momento)
    }
  })
}

function colunaEm(h: Historia, instante: number): Coluna | null {
  if (instante < h.criado) return null
  let atual: Coluna | null = null
  for (const p of h.passagens) {
    if (p.desde > instante) break
    atual = p.coluna
  }
  return atual
}

/* ───────────── cálculo ───────────── */

function medirPeriodo(lista: Historia[], inicioMs: number, fimMs: number, andamentoEm: number): DiaMetrica {
  const dentro = (t: number): boolean => t >= inicioMs && t < fimMs
  const criados = lista.filter((h) => dentro(h.criado))
  return {
    dia: '',
    criados: criados.length,
    criadosIa: criados.filter((h) => h.autor === 'ia').length,
    forjados: lista.filter((h) => h.forjado.some(dentro)).length,
    emAndamento: lista.filter((h) => {
      const c = colunaEm(h, andamentoEm)
      return c !== null && ANDAMENTO.includes(c)
    }).length
  }
}

export function lerMetricas(recorte: RecorteSprint): MetricasSprint {
  const agoraMs = Date.now()
  const hoje = diaLocal(new Date(agoraMs))
  const sprint = sprintAtual(recorte, hoje)
  const lista = historias(recorte)

  // Dias do sprint: os que ainda não chegaram ficam zerados (a tela os mostra apagados).
  const totalDias = Math.round((meiaNoite(sprint.fim).getTime() - meiaNoite(sprint.inicio).getTime()) / DIA_MS) + 1
  const diasDoSprint = Array.from({ length: Math.max(totalDias, 1) }, (_, i) => somarDias(sprint.inicio, i))
  const dias: DiaMetrica[] = diasDoSprint.map((dia) => {
    if (dia > hoje) return { dia, criados: 0, criadosIa: 0, forjados: 0, emAndamento: 0 }
    const fim = fimDoDia(dia, agoraMs)
    return { ...medirPeriodo(lista, meiaNoite(dia).getTime(), fim, fim - 1), dia }
  })

  const semanaAtual = segunda(hoje)
  const semanas: SemanaMetrica[] = Array.from({ length: 8 }, (_, i) => {
    const inicio = somarDias(semanaAtual, (i - 7) * 7)
    const fim = Math.min(meiaNoite(somarDias(inicio, 7)).getTime(), agoraMs)
    return { ...medirPeriodo(lista, meiaNoite(inicio).getTime(), fim, fim - 1), dia: inicio, inicio }
  })

  // Tempo em cada coluna: só as passagens que terminaram (o card já saiu dela).
  const somas = new Map<Coluna, { total: number; n: number }>()
  for (const h of lista) {
    h.passagens.forEach((p, i) => {
      const proxima = h.passagens[i + 1]
      if (!proxima || p.coluna === 'Feito') return
      const atual = somas.get(p.coluna) ?? { total: 0, n: 0 }
      atual.total += Math.max(0, proxima.desde - p.desde)
      atual.n += 1
      somas.set(p.coluna, atual)
    })
  }
  const tempoPorColuna: TempoNaColuna[] = COLUNAS.filter((c) => c !== 'Feito').map((coluna) => {
    const s = somas.get(coluna)
    return { coluna, mediaHoras: s && s.n > 0 ? s.total / s.n / 3_600_000 : null, amostras: s?.n ?? 0 }
  })

  // Cards do sprint: os que existiam até o fim dele e não chegaram já forjados ao início.
  const inicioMs = meiaNoite(sprint.inicio).getTime()
  const fimSprintMs = meiaNoite(somarDias(sprint.fim, 1)).getTime()
  const doSprint = lista.filter((h) => h.criado < fimSprintMs && colunaEm(h, inicioMs - 1) !== 'Feito')
  const pontos = (h: Historia): number => PONTOS_TAMANHO[h.card.tamanho] ?? 1

  const medidos = diasDoSprint.map((dia) => {
    if (dia > hoje) return { dia, escopo: null, restante: null }
    const fim = fimDoDia(dia, agoraMs) - 1
    const existentes = doSprint.filter((h) => h.criado <= fim)
    return {
      dia,
      escopo: existentes.reduce((soma, h) => soma + pontos(h), 0),
      restante: existentes.filter((h) => colunaEm(h, fim) !== 'Feito').reduce((soma, h) => soma + pontos(h), 0)
    }
  })
  const ultimoMedido = [...medidos].reverse().find((m) => m.escopo !== null)
  const pontosTotal = ultimoMedido?.escopo ?? 0
  const pontosRestantes = ultimoMedido?.restante ?? 0
  // A linha ideal sai do escopo de agora: se entrou card no meio, ela já conta com ele.
  const passos = Math.max(diasDoSprint.length - 1, 1)
  const burndown: PontoBurndown[] = medidos.map((m, i) => ({ ...m, ideal: pontosTotal * (1 - i / passos) }))

  const cards: OrigemCard[] = doSprint
    .map((h) => ({
      id: h.card.id,
      titulo: h.card.titulo,
      coluna: h.card.coluna,
      tamanho: h.card.tamanho,
      autor: h.autor,
      criadoEm: h.card.criadoEm
    }))
    .sort((a, b) => b.criadoEm.localeCompare(a.criadoEm))

  const essaSemana = semanas[semanas.length - 1]
  return {
    sprint,
    hoje,
    dias,
    semanas,
    tempoPorColuna,
    cards,
    burndown,
    resumo: {
      criadosSemana: essaSemana.criados,
      forjadosSemana: essaSemana.forjados,
      emAndamento: lista.filter((h) => ANDAMENTO.includes(h.card.coluna)).length,
      fracaoIa: cards.length ? cards.filter((c) => c.autor === 'ia').length / cards.length : 0,
      pontosTotal,
      pontosRestantes
    }
  }
}
