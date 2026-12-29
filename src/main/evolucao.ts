import type {
  CriterioMatriz,
  EixoDaMatriz,
  EixoRadar,
  EstadoCriterio,
  Evidencia,
  Marco,
  PontoXp,
  ResumoEvolucao,
  Tamanho
} from '../shared/api'
import { banco } from './banco'

/**
 * Trilha de evolução a partir dos cards forjados. O peso vem da
 * complexidade, não da quantidade: dez tarefas triviais valem menos que
 * uma difícil.
 */
export const XP_POR_TAMANHO: Record<Tamanho, number> = { P: 10, M: 25, G: 60 }

const SEMANA_MS = 7 * 24 * 60 * 60 * 1000
const SEMANAS = 8
/** Abaixo disto, uma porcentagem diz mais sobre o acaso que sobre você. */
const AMOSTRA_MINIMA = 3
const EVIDENCIAS_POR_CRITERIO = 8

interface Linha {
  id: string
  titulo: string
  stack: string
  tamanho: Tamanho
  criterios: string
  concluido_em: string
  projeto_id: string | null
  passagem: string
  subtarefas: number
  sessoes: number
  progressos: number
  revisoes: number
  retornos: number
  checagens: number
  comentarios: number
}

/** O card forjado com tudo que a matriz precisa olhar. */
interface Forjado extends Evidencia {
  comProjeto: boolean
  comPassagem: boolean
  passouRevisao: boolean
  voltouDaRevisao: boolean
  comChecagem: boolean
  comComentario: boolean
}

/** Só o total, sem montar a matriz: é o que vai para o ranking. */
export function totalForjado(): { xp: number; cards: number } {
  const linhas = banco()
    .prepare("SELECT tamanho, count(*) AS n FROM cards WHERE coluna = 'Feito' AND concluido_em IS NOT NULL GROUP BY tamanho")
    .all() as { tamanho: Tamanho; n: number }[]
  return {
    xp: linhas.reduce((soma, l) => soma + (XP_POR_TAMANHO[l.tamanho] ?? XP_POR_TAMANHO.M) * l.n, 0),
    cards: linhas.reduce((soma, l) => soma + l.n, 0)
  }
}

function lerStack(bruto: string): string[] {
  try {
    const lido: unknown = JSON.parse(bruto)
    if (Array.isArray(lido)) return lido.filter((s): s is string => typeof s === 'string')
  } catch {
    // Stack ilegível conta como vazia.
  }
  return []
}

function forjados(): Forjado[] {
  // Os textos de "movido" vêm de moverCard: "Movido para X (de Y)" e "Forjado (de Y)".
  const linhas = banco()
    .prepare(
      `SELECT c.id, c.titulo, c.stack, c.tamanho, c.criterios, c.concluido_em, c.projeto_id, c.passagem,
         (SELECT COUNT(*) FROM subtarefas s WHERE s.card_id = c.id) AS subtarefas,
         (SELECT COUNT(*) FROM eventos e WHERE e.card_id = c.id AND e.tipo = 'sessao') AS sessoes,
         (SELECT COUNT(*) FROM eventos e WHERE e.card_id = c.id AND e.tipo = 'progresso') AS progressos,
         (SELECT COUNT(*) FROM eventos e WHERE e.card_id = c.id AND e.tipo = 'movido'
            AND (e.texto LIKE 'Movido para Em revisão%' OR e.texto LIKE 'Forjado (de Em revisão)%')) AS revisoes,
         (SELECT COUNT(*) FROM eventos e WHERE e.card_id = c.id AND e.tipo = 'movido'
            AND e.texto LIKE 'Movido para %' AND (e.texto LIKE '%(de Em revisão)' OR e.texto LIKE '%(de Feito)')) AS retornos,
         (SELECT COUNT(*) FROM eventos e WHERE e.card_id = c.id AND e.tipo = 'comando'
            AND (lower(e.texto) LIKE '%test%' OR lower(e.texto) LIKE '%lint%' OR lower(e.texto) LIKE '%typecheck%'
              OR lower(e.texto) LIKE '%tsc%' OR lower(e.texto) LIKE '%spec%')) AS checagens,
         (SELECT COUNT(*) FROM eventos e WHERE e.card_id = c.id AND e.tipo = 'comentario' AND e.autor = 'voce') AS comentarios
       FROM cards c
       WHERE c.coluna = 'Feito' AND c.concluido_em IS NOT NULL
       ORDER BY c.concluido_em DESC`
    )
    .all() as unknown as Linha[]

  return linhas.map((l) => ({
    cardId: l.id,
    titulo: l.titulo,
    stack: lerStack(l.stack),
    tamanho: l.tamanho,
    xp: XP_POR_TAMANHO[l.tamanho] ?? XP_POR_TAMANHO.M,
    concluidoEm: l.concluido_em,
    comCriterios: l.criterios.trim().length > 0,
    comPlano: l.subtarefas > 0,
    comIa: l.sessoes > 0,
    comProgresso: l.progressos > 0,
    comProjeto: l.projeto_id !== null,
    comPassagem: l.passagem.trim().length > 0,
    passouRevisao: l.revisoes > 0,
    voltouDaRevisao: l.retornos > 0,
    comChecagem: l.checagens > 0,
    comComentario: l.comentarios > 0
  }))
}

/** Critério em porcentagem: quantos do grupo fazem a coisa. */
function porcentagem(
  id: string,
  texto: string,
  como: string,
  meta: number,
  grupo: Forjado[],
  faz: (c: Forjado) => boolean
): CriterioMatriz {
  const sim = grupo.filter(faz)
  const valor = grupo.length ? Math.round((sim.length / grupo.length) * 100) : 0
  const estado: EstadoCriterio = grupo.length < AMOSTRA_MINIMA ? 'sem-dados' : valor >= meta ? 'atingido' : 'caminho'
  return { id, texto, como, valor, meta, unidade: '%', estado, evidencias: sim.slice(0, EVIDENCIAS_POR_CRITERIO).map((c) => c.cardId) }
}

/** Critério em contagem: quantos já há, contra uma meta. */
function contagem(
  id: string,
  texto: string,
  como: string,
  meta: number,
  unidade: CriterioMatriz['unidade'],
  valor: number,
  evidencias: Forjado[],
  temDados: boolean
): CriterioMatriz {
  const estado: EstadoCriterio = !temDados ? 'sem-dados' : valor >= meta ? 'atingido' : 'caminho'
  return { id, texto, como, valor, meta, unidade, estado, evidencias: evidencias.slice(0, EVIDENCIAS_POR_CRITERIO).map((c) => c.cardId) }
}

function semanasAtivas(cards: Forjado[], agora: number): number[] {
  const semanas = Array.from({ length: SEMANAS }, () => 0)
  for (const c of cards) {
    const atras = Math.floor((agora - new Date(c.concluidoEm).getTime()) / SEMANA_MS)
    if (atras >= 0 && atras < SEMANAS) semanas[SEMANAS - 1 - atras] += 1
  }
  return semanas
}

/**
 * Quatro eixos com critérios que você consegue verificar abrindo os cards.
 * As metas são um ponto de partida para a conversa com quem te acompanha,
 * não uma régua oficial de cargo.
 */
function matriz(cards: Forjado[], semanas: number[]): EixoDaMatriz[] {
  const temCards = cards.length > 0
  const grandes = cards.filter((c) => c.tamanho === 'G')
  const stacks = new Map<string, Forjado>()
  for (const c of cards) for (const s of c.stack) if (!stacks.has(s)) stacks.set(s, c)
  const medios = cards.filter((c) => c.tamanho !== 'P')
  const revisados = cards.filter((c) => c.passouRevisao)

  return [
    {
      id: 'tecnica',
      nome: 'Técnica',
      descricao: 'Profundidade e amplitude do que você entrega.',
      criterios: [
        contagem('tecnica-g', 'Entrega cards grandes', 'cards de tamanho G forjados', 3, 'cards', grandes.length, grandes, temCards),
        contagem('tecnica-stacks', 'Trabalha em mais de uma stack', 'stacks diferentes nos cards forjados', 3, 'stacks', stacks.size, [...stacks.values()], temCards),
        porcentagem('tecnica-repo', 'Trabalha em projetos reais', 'cards forjados ligados a um projeto', 70, cards, (c) => c.comProjeto)
      ]
    },
    {
      id: 'autonomia',
      nome: 'Autonomia',
      descricao: 'Decidir o próximo passo sem esperar alguém dizer.',
      criterios: [
        porcentagem('autonomia-pronto', 'Define o que é pronto antes de começar', 'cards forjados com critérios de aceite', 80, cards, (c) => c.comCriterios),
        porcentagem('autonomia-plano', 'Quebra tarefas médias e grandes em passos', 'cards M e G com subtarefas', 70, medios, (c) => c.comPlano),
        contagem(
          'autonomia-ritmo',
          'Entrega com constância',
          `semanas com card forjado, das últimas ${SEMANAS}`,
          5,
          'semanas',
          semanas.filter((n) => n > 0).length,
          cards,
          temCards
        )
      ]
    },
    {
      id: 'qualidade',
      nome: 'Qualidade',
      descricao: 'Entregar algo que funciona e que outra pessoa conferiu.',
      criterios: [
        porcentagem('qualidade-revisao', 'Passa o trabalho por revisão', 'cards forjados que passaram por Em revisão', 80, cards, (c) => c.passouRevisao),
        porcentagem('qualidade-checagem', 'Roda testes ou checagens antes de entregar', 'cards com comando de teste, lint ou typecheck', 60, cards, (c) => c.comChecagem),
        porcentagem('qualidade-primeira', 'Acerta de primeira na revisão', 'cards revisados que não voltaram de Em revisão', 80, revisados, (c) => !c.voltouDaRevisao)
      ]
    },
    {
      id: 'colaboracao',
      nome: 'Colaboração',
      descricao: 'Deixar o trabalho legível para quem vem depois.',
      criterios: [
        porcentagem('colaboracao-rastro', 'Deixa rastro do andamento', 'cards com progresso registrado', 60, cards, (c) => c.comProgresso),
        porcentagem('colaboracao-decisoes', 'Explica decisões no card', 'cards com comentário seu', 50, cards, (c) => c.comComentario),
        porcentagem('colaboracao-passagem', 'Deixa o contexto pronto para quem continua', 'cards com passagem de contexto', 50, cards, (c) => c.comPassagem)
      ]
    }
  ]
}

/** Quanto do eixo já cobre as metas: média de valor/meta (até 1) nos critérios com amostra. */
function notaDoEixo(eixo: EixoDaMatriz): number | null {
  const comDados = eixo.criterios.filter((c) => c.estado !== 'sem-dados')
  if (comDados.length === 0) return null
  return comDados.reduce((soma, c) => soma + Math.min(c.valor / c.meta, 1), 0) / comDados.length
}

const DIA_MS = 24 * 60 * 60 * 1000

function radar(cards: Forjado[], agora: number): EixoRadar[] {
  const atual = matriz(cards, semanasAtivas(cards, agora))
  const corte = agora - 30 * DIA_MS
  const antigos = cards.filter((c) => new Date(c.concluidoEm).getTime() <= corte)
  const anterior = matriz(antigos, semanasAtivas(antigos, corte))
  return atual.map((eixo, i) => ({ id: eixo.id, nome: eixo.nome, agora: notaDoEixo(eixo), antes: notaDoEixo(anterior[i]) }))
}

/** Maior sequência de semanas seguidas com card forjado, e quando ela chegou a n. */
function sequenciaDeSemanas(ordem: Forjado[], n: number): { maior: number; chegouEm: Forjado | null } {
  let maior = 0
  let atual = 0
  let ultimaSemana: number | null = null
  let chegouEm: Forjado | null = null
  for (const c of ordem) {
    const semana = Math.floor(new Date(c.concluidoEm).getTime() / (7 * DIA_MS))
    if (semana === ultimaSemana) continue
    atual = ultimaSemana !== null && semana === ultimaSemana + 1 ? atual + 1 : 1
    ultimaSemana = semana
    maior = Math.max(maior, atual)
    if (!chegouEm && atual >= n) chegouEm = c
  }
  return { maior, chegouEm }
}

/** Marcos da trilha: cada um aponta o card que fechou a conta. */
function marcos(ordem: Forjado[], linha: PontoXp[]): Marco[] {
  const xpEm = (c: Forjado | null): number | null => (c ? (linha.find((p) => p.cardId === c.cardId)?.xp ?? null) : null)
  const enesimo = (
    id: string,
    titulo: string,
    descricao: string,
    meta: number,
    conta: (c: Forjado) => boolean
  ): Marco => {
    const que = ordem.filter(conta)
    const fechou = que[meta - 1] ?? null
    return { id, titulo, descricao, valor: Math.min(que.length, meta), meta, atingidoEm: fechou?.concluidoEm ?? null, xpNoMarco: xpEm(fechou) }
  }

  const stacks = new Set<string>()
  let terceiraStack: Forjado | null = null
  for (const c of ordem) {
    for (const s of c.stack) stacks.add(s)
    if (!terceiraStack && stacks.size >= 3) terceiraStack = c
  }
  const ritmo = sequenciaDeSemanas(ordem, 4)
  const ritmoLongo = sequenciaDeSemanas(ordem, 8)

  return [
    enesimo('primeiro', 'Primeira peça', 'Forjou o primeiro card', 1, () => true),
    enesimo('revisao', 'Olho de fora', 'Primeiro card que passou por revisão', 1, (c) => c.passouRevisao),
    enesimo('grande', 'Peça grande', 'Primeiro card G forjado', 1, (c) => c.tamanho === 'G'),
    enesimo('criterios', 'Pronto bem definido', '10 cards com critérios de aceite', 10, (c) => c.comCriterios),
    {
      id: 'stacks',
      titulo: 'Várias bigornas',
      descricao: 'Cards em 3 stacks diferentes',
      valor: Math.min(stacks.size, 3),
      meta: 3,
      atingidoEm: terceiraStack?.concluidoEm ?? null,
      xpNoMarco: xpEm(terceiraStack)
    },
    enesimo('checagem', 'Confere antes', '10 cards com teste, lint ou typecheck', 10, (c) => c.comChecagem),
    {
      id: 'ritmo',
      titulo: 'Forja acesa',
      descricao: '4 semanas seguidas com card forjado',
      valor: Math.min(ritmo.maior, 4),
      meta: 4,
      atingidoEm: ritmo.chegouEm?.concluidoEm ?? null,
      xpNoMarco: xpEm(ritmo.chegouEm)
    },
    enesimo('passagem', 'Bastão passado', '5 cards com passagem de contexto', 5, (c) => c.comPassagem),
    enesimo('vinte-cinco', 'Oficina cheia', '25 cards forjados', 25, () => true),
    enesimo('grandes', 'Peças de mestre', '10 cards G forjados', 10, (c) => c.tamanho === 'G'),
    {
      id: 'ritmo-longo',
      titulo: 'Fogo que não apaga',
      descricao: '8 semanas seguidas com card forjado',
      valor: Math.min(ritmoLongo.maior, 8),
      meta: 8,
      atingidoEm: ritmoLongo.chegouEm?.concluidoEm ?? null,
      xpNoMarco: xpEm(ritmoLongo.chegouEm)
    },
    enesimo('cinquenta', 'Meio cento', '50 cards forjados', 50, () => true)
  ]
}

export function resumoEvolucao(): ResumoEvolucao {
  const cards = forjados()
  const agora = Date.now()
  const semanas = semanasAtivas(cards, agora)
  const ordem = [...cards].sort((a, b) => a.concluidoEm.localeCompare(b.concluidoEm))
  let acumulado = 0
  const linhaXp: PontoXp[] = ordem.map((c) => ({ data: c.concluidoEm, xp: (acumulado += c.xp), cardId: c.cardId }))

  const porStack = new Map<string, { xp: number; cards: number }>()
  for (const c of cards) {
    for (const item of c.stack.length ? c.stack : ['Sem stack']) {
      const atual = porStack.get(item) ?? { xp: 0, cards: 0 }
      porStack.set(item, { xp: atual.xp + c.xp, cards: atual.cards + 1 })
    }
  }

  const evidencias: Evidencia[] = cards.map((c) => ({
    cardId: c.cardId,
    titulo: c.titulo,
    stack: c.stack,
    tamanho: c.tamanho,
    xp: c.xp,
    concluidoEm: c.concluidoEm,
    comCriterios: c.comCriterios,
    comPlano: c.comPlano,
    comIa: c.comIa,
    comProgresso: c.comProgresso
  }))

  return {
    linhaXp,
    radar: radar(cards, agora),
    marcos: marcos(ordem, linhaXp),
    matriz: matriz(cards, semanas),
    xpTotal: cards.reduce((soma, c) => soma + c.xp, 0),
    porStack: [...porStack.entries()].map(([stack, v]) => ({ stack, ...v })).sort((a, b) => b.xp - a.xp),
    semanas,
    evidencias: evidencias.slice(0, 30)
  }
}

const ESTADO_TEXTO: Record<EstadoCriterio, string> = {
  atingido: 'atingido',
  caminho: 'no caminho',
  'sem-dados': 'poucos dados'
}

/** Texto curto para uma tabela Markdown: sem barra vertical nem quebra de linha. */
const celula = (texto: string): string => texto.replace(/\|/g, '\\|').replace(/\s+/g, ' ').trim()

const medida = (c: CriterioMatriz): string => (c.unidade === '%' ? `${c.valor}% (meta ${c.meta}%)` : `${c.valor} de ${c.meta} ${c.unidade}`)

/**
 * A matriz e as evidências em Markdown, para levar a uma conversa de
 * feedback. Só sai o que já está nos cards: título, tamanho, stack e datas.
 */
export function evolucaoEmMarkdown(resumo: ResumoEvolucao, cards: Forjado[] = forjados()): string {
  const hoje = new Date().toLocaleDateString('pt-BR')
  const linhas: string[] = [
    '# Evolução: matriz júnior → pleno',
    '',
    `Gerado pela Bigorna em ${hoje}, a partir de ${cards.length} ${cards.length === 1 ? 'card forjado' : 'cards forjados'}. ${resumo.xpTotal} XP.`,
    '',
    'Cada critério é medido nos cards desta máquina. As metas são um ponto de partida para a conversa, não uma régua de cargo.',
    ''
  ]
  for (const eixo of resumo.matriz) {
    linhas.push(`## ${eixo.nome}`, '', eixo.descricao, '', '| Critério | Como se mede | Hoje | Estado | Cards |', '| --- | --- | --- | --- | --- |')
    for (const c of eixo.criterios) {
      linhas.push(`| ${celula(c.texto)} | ${celula(c.como)} | ${medida(c)} | ${ESTADO_TEXTO[c.estado]} | ${c.evidencias.join(', ') || '–'} |`)
    }
    linhas.push('')
  }
  linhas.push('## Evidências', '')
  if (cards.length === 0) linhas.push('Ainda não há card forjado.')
  for (const c of cards) {
    const selos = [
      c.comCriterios && 'critérios',
      c.comPlano && 'plano',
      c.comIa && 'com IA',
      c.passouRevisao && 'revisado',
      c.comChecagem && 'checado',
      c.comPassagem && 'passagem'
    ].filter(Boolean)
    const stack = c.stack.length ? ` · ${c.stack.join(', ')}` : ''
    linhas.push(`- **${c.cardId}** ${celula(c.titulo)} · ${c.tamanho}${stack} · ${c.concluidoEm.slice(0, 10)}${selos.length ? ` · ${selos.join(', ')}` : ''}`)
  }
  linhas.push('')
  return linhas.join('\n')
}
