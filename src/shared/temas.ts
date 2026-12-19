/**
 * Temas visuais: cores por cima do tema escuro e a ambientação da Home.
 * Cada tema é um JSON em src/renderer/src/temas/ (sem código), para a
 * comunidade poder mandar um tema novo por PR. As regras daqui valem para
 * todos: formato, contraste mínimo e as datas dos temas sazonais.
 */

export const AMBIENTES = ['nenhum', 'lava', 'neve', 'fogos', 'morcegos', 'ovos', 'coracoes'] as const
export type Ambiente = (typeof AMBIENTES)[number]

/** Período do tema sazonal. Datas em "MM-DD"; o fim pode cair no ano seguinte (27/12 a 06/01). */
export type Periodo = { tipo: 'fixo'; inicio: string; fim: string } | { tipo: 'pascoa'; antes: number; depois: number }

export interface TemaVisual {
  id: string
  nome: string
  descricao: string
  autor: string
  ambiente: Ambiente
  periodo: Periodo | null
  /** Tokens do tema escuro trocados por este tema, como "--cor-brasa": "#ff5a1f". */
  cores: Record<string, string>
}

export const ID_PADRAO = 'padrao'

/* ───────────── Formato ───────────── */

/** Só cores: um tema não muda espaço, fonte nem movimento. */
const CHAVE_COR = /^--(?:cor|ansi|diff|terminal)-[a-z-]+$|^--(?:borda|brasa|info)-rgb$/
const VALOR_COR = /^#[0-9a-f]{6}$|^rgb\(\d{1,3} \d{1,3} \d{1,3}(?: \/ \d{1,3}%)?\)$|^\d{1,3} \d{1,3} \d{1,3}$/i
const DATA_MM_DD = /^(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/

/** Lê e confere um tema vindo de JSON. Devolve o tema ou a lista do que está errado. */
export function validarTema(dados: unknown): { tema: TemaVisual } | { erros: string[] } {
  const erros: string[] = []
  if (!dados || typeof dados !== 'object') return { erros: ['O tema não é um objeto JSON'] }
  const d = dados as Record<string, unknown>
  const texto = (campo: string, max: number): string => {
    const valor = d[campo]
    if (typeof valor !== 'string' || !valor.trim()) erros.push(`"${campo}" precisa ser texto`)
    else if (valor.length > max) erros.push(`"${campo}" passa de ${max} caracteres`)
    return typeof valor === 'string' ? valor.trim() : ''
  }
  const id = texto('id', 40)
  if (id && !/^[a-z0-9-]+$/.test(id)) erros.push('"id" só pode ter letras minúsculas, números e hífen')
  const nome = texto('nome', 40)
  const descricao = texto('descricao', 160)
  const autor = texto('autor', 60)

  const ambiente = d.ambiente
  if (!(AMBIENTES as readonly unknown[]).includes(ambiente)) erros.push(`"ambiente" precisa ser um destes: ${AMBIENTES.join(', ')}`)

  let periodo: Periodo | null = null
  if (d.periodo !== null && d.periodo !== undefined) {
    const p = d.periodo as Record<string, unknown>
    if (p.tipo === 'fixo' && typeof p.inicio === 'string' && typeof p.fim === 'string' && DATA_MM_DD.test(p.inicio) && DATA_MM_DD.test(p.fim)) {
      periodo = { tipo: 'fixo', inicio: p.inicio, fim: p.fim }
    } else if (p.tipo === 'pascoa' && Number.isInteger(p.antes) && Number.isInteger(p.depois) && (p.antes as number) >= 0 && (p.depois as number) >= 0 && (p.antes as number) <= 30 && (p.depois as number) <= 30) {
      periodo = { tipo: 'pascoa', antes: p.antes as number, depois: p.depois as number }
    } else {
      erros.push('"periodo" precisa ser null, {"tipo":"fixo","inicio":"MM-DD","fim":"MM-DD"} ou {"tipo":"pascoa","antes":N,"depois":N}')
    }
  }

  const cores: Record<string, string> = {}
  if (!d.cores || typeof d.cores !== 'object' || Array.isArray(d.cores)) erros.push('"cores" precisa ser um objeto')
  else {
    for (const [chave, valor] of Object.entries(d.cores as Record<string, unknown>)) {
      if (!CHAVE_COR.test(chave)) erros.push(`${chave}: só tokens de cor (--cor-*, --ansi-*, --diff-*, --terminal-*, --*-rgb)`)
      else if (typeof valor !== 'string' || !VALOR_COR.test(valor)) erros.push(`${chave}: use #rrggbb, rgb(r g b / n%) ou "r g b"`)
      else cores[chave] = valor
    }
  }

  if (erros.length) return { erros }
  return { tema: { id, nome, descricao, autor, ambiente: ambiente as Ambiente, periodo, cores } }
}

/* ───────────── Contraste ───────────── */

function luminancia(hex: string): number {
  const canais = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
  const [r, g, b] = canais.map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

/** Razão de contraste WCAG entre duas cores #rrggbb. */
export function contraste(a: string, b: string): number {
  const [claro, escuro] = [luminancia(a), luminancia(b)].sort((x, y) => y - x)
  return (claro + 0.05) / (escuro + 0.05)
}

const ANSI_LEGIVEIS = ['vermelho', 'verde', 'amarelo', 'azul', 'magenta', 'ciano', 'branco'].flatMap((c) => [`--ansi-${c}`, `--ansi-${c}-claro`])

/**
 * Pares que todo tema precisa cumprir, medidos com as cores finais (tokens do
 * escuro + as do tema). Texto e terminal pedem AA (4,5:1); o texto principal,
 * 7:1. O preto ANSI fica de fora (é preto no fundo preto em qualquer terminal),
 * e o preto claro, usado para texto apagado, pede 3:1.
 */
export const REGRAS_CONTRASTE: { frente: string; fundo: string; minimo: number }[] = [
  ...['--cor-fundo', '--cor-superficie', '--cor-superficie-elevada', '--cor-superficie-brasa', '--cor-campo', '--cor-terminal'].map((fundo) => ({ frente: '--cor-texto', fundo, minimo: 7 })),
  ...['--cor-fundo', '--cor-superficie', '--cor-superficie-elevada', '--cor-superficie-brasa'].flatMap((fundo) => [
    { frente: '--cor-texto-secundario', fundo, minimo: 4.5 },
    { frente: '--cor-texto-apagado', fundo, minimo: 4.5 },
    { frente: '--cor-brasa-rotulo', fundo, minimo: 4.5 }
  ]),
  { frente: '--cor-brasa', fundo: '--cor-fundo', minimo: 3 },
  { frente: '--cor-sobre-brasa', fundo: '--cor-brasa', minimo: 4.5 },
  ...ANSI_LEGIVEIS.map((frente) => ({ frente, fundo: '--cor-terminal', minimo: 4.5 })),
  { frente: '--ansi-preto-claro', fundo: '--cor-terminal', minimo: 3 }
]

/** O que não passa no contraste, já com a medida. Lista vazia = tema aprovado. */
export function problemasDeContraste(cores: Record<string, string>): string[] {
  const problemas: string[] = []
  for (const { frente, fundo, minimo } of REGRAS_CONTRASTE) {
    const a = cores[frente]
    const b = cores[fundo]
    if (!a?.startsWith('#') || !b?.startsWith('#')) {
      problemas.push(`${frente} sobre ${fundo}: precisa ser #rrggbb para medir`)
      continue
    }
    const medida = contraste(a, b)
    if (medida < minimo) problemas.push(`${frente} sobre ${fundo}: ${medida.toFixed(2)}:1, mínimo ${minimo}:1`)
  }
  return problemas
}

/* ───────────── Datas ───────────── */

/** Domingo de Páscoa (calendário gregoriano), pelo algoritmo de Meeus/Jones/Butcher. */
export function pascoa(ano: number): Date {
  const a = ano % 19
  const b = Math.floor(ano / 100)
  const c = ano % 100
  const d = Math.floor(b / 4)
  const e = b % 4
  const f = Math.floor((b + 8) / 25)
  const g = Math.floor((b - f + 1) / 3)
  const h = (19 * a + b - d - g + 15) % 30
  const i = Math.floor(c / 4)
  const k = c % 4
  const l = (32 + 2 * e + 2 * i - h - k) % 7
  const m = Math.floor((a + 11 * h + 22 * l) / 451)
  const mes = Math.floor((h + l - 7 * m + 114) / 31)
  const dia = ((h + l - 7 * m + 114) % 31) + 1
  return new Date(ano, mes - 1, dia)
}

function diaDoAno(data: Date): number {
  return Math.round((new Date(data.getFullYear(), data.getMonth(), data.getDate()).getTime() - new Date(data.getFullYear(), 0, 1).getTime()) / 86_400_000)
}

/** "MM-DD" como número comparável (1231 = 31/12). */
function mmdd(data: Date): number {
  return (data.getMonth() + 1) * 100 + data.getDate()
}

/** A data cai no período? Usa o relógio local do computador; nada sai da máquina. */
export function estaNoPeriodo(periodo: Periodo, data: Date): boolean {
  if (periodo.tipo === 'fixo') {
    const hoje = mmdd(data)
    const inicio = Number(periodo.inicio.replace('-', ''))
    const fim = Number(periodo.fim.replace('-', ''))
    return inicio <= fim ? hoje >= inicio && hoje <= fim : hoje >= inicio || hoje <= fim
  }
  const domingo = pascoa(data.getFullYear())
  const distancia = diaDoAno(data) - diaDoAno(domingo)
  return distancia >= -periodo.antes && distancia <= periodo.depois
}

/** O tema sazonal do dia, se houver (o primeiro da lista que bater). */
export function temaSazonal(temas: readonly TemaVisual[], data: Date): TemaVisual | null {
  return temas.find((t) => t.periodo && estaNoPeriodo(t.periodo, data)) ?? null
}

/**
 * Qual tema vale agora: o fixo escolhido; senão, com os automáticos ligados,
 * o da data; senão, o padrão.
 */
export function temaAtivo(temas: readonly TemaVisual[], escolha: { automaticos: boolean; fixo: string }, data: Date): TemaVisual | null {
  if (escolha.fixo !== ID_PADRAO) {
    const fixo = temas.find((t) => t.id === escolha.fixo)
    if (fixo) return fixo
  }
  if (escolha.automaticos) return temaSazonal(temas, data)
  return null
}
