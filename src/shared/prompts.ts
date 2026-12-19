/**
 * Biblioteca de prompts: tipos e regras puras, iguais no main e no renderer.
 * Nada aqui lê disco nem banco.
 */

export interface Prompt {
  id: string
  /** null = global (vale em qualquer projeto). */
  projetoId: string | null
  nome: string
  descricao: string
  /** Como "Ctrl+Shift+R"; vazio = sem atalho. */
  atalho: string
  tags: string[]
  texto: string
  /** Veio no pacote inicial da Bigorna (a pessoa pode editar ou apagar). */
  inicial: boolean
  atualizadoEm: string
}

export interface NovoPrompt {
  projetoId: string | null
  nome: string
  descricao: string
  atalho: string
  tags: string[]
  texto: string
}

export const LIMITES_PROMPT = {
  nome: 80,
  descricao: 200,
  texto: 8000,
  tag: 24,
  tags: 8,
  /** Prompts num arquivo importado. */
  importar: 500,
  /** Tamanho máximo do arquivo importado, em bytes. */
  arquivo: 2 * 1024 * 1024,
  valorVariavel: 4000
} as const

/** Abre a biblioteca no terminal. A barra fica com as CLIs: nas três ela abre os comandos delas. */
export const ATALHO_BIBLIOTECA = 'Ctrl+Shift+Space'

/**
 * Teclas que não podem ser atalho de prompt: Ctrl+Shift+F é o modo foco, C e V
 * copiam e colam em muitos terminais e Space abre a própria biblioteca.
 */
const RESERVADAS = new Set(['F', 'C', 'V'])

/** Variáveis do texto, na ordem em que aparecem e sem repetir: {{arquivo}}, {{ erro }}. */
export function extrairVariaveis(texto: string): string[] {
  const vistas = new Set<string>()
  for (const achado of texto.matchAll(/\{\{\s*([\p{L}\p{N}_-]{1,40})\s*\}\}/gu)) vistas.add(achado[1])
  return [...vistas]
}

/** Troca cada {{variavel}} pelo valor. Variável sem valor fica como estava, para ninguém mandar um buraco sem ver. */
export function preencher(texto: string, valores: Record<string, string>): string {
  return texto.replace(/\{\{\s*([\p{L}\p{N}_-]{1,40})\s*\}\}/gu, (inteiro, nome: string) =>
    Object.hasOwn(valores, nome) ? valores[nome] : inteiro
  )
}

/** "Variável arquivo_alvo" → "arquivo alvo", para o rótulo do campo. */
export function rotuloDaVariavel(nome: string): string {
  return nome.replace(/[_-]+/g, ' ').trim()
}

/**
 * Atalho num formato só: "Ctrl+Shift+<letra ou número>". Devolve vazio para
 * sem atalho e null quando não serve (com o porquê em `motivoDoAtalho`).
 */
export function normalizarAtalho(bruto: string): string | null {
  const limpo = bruto.trim()
  if (!limpo) return ''
  const partes = limpo.split('+').map((p) => p.trim().toLowerCase())
  const tecla = partes.at(-1) ?? ''
  const mods = new Set(partes.slice(0, -1))
  if (mods.size !== 2 || !mods.has('ctrl') || !mods.has('shift')) return null
  if (!/^[a-z0-9]$/.test(tecla)) return null
  const maiuscula = tecla.toUpperCase()
  if (RESERVADAS.has(maiuscula)) return null
  return `Ctrl+Shift+${maiuscula}`
}

export function motivoDoAtalho(bruto: string): string | null {
  if (normalizarAtalho(bruto) !== null) return null
  const tecla = bruto.trim().split('+').at(-1)?.trim().toUpperCase() ?? ''
  if (RESERVADAS.has(tecla)) return `Ctrl+Shift+${tecla} já é do app ou do terminal`
  return 'Use Ctrl+Shift com uma letra ou um número'
}

/** O atalho que um evento de teclado forma, no mesmo formato de `normalizarAtalho`. */
export function atalhoDoEvento(evento: { ctrlKey: boolean; shiftKey: boolean; altKey: boolean; metaKey: boolean; code: string }): string | null {
  if (!evento.ctrlKey || !evento.shiftKey || evento.altKey || evento.metaKey) return null
  // code, e não key: com Shift a tecla 1 vira "!" (e no ABNT2 outras mudam de lugar).
  const achado = /^(?:Key([A-Z])|Digit([0-9]))$/.exec(evento.code)
  const tecla = achado?.[1] ?? achado?.[2]
  return tecla && !RESERVADAS.has(tecla) ? `Ctrl+Shift+${tecla}` : null
}

export function normalizarTags(tags: readonly unknown[]): string[] {
  const vistas = new Set<string>()
  for (const tag of tags) {
    if (typeof tag !== 'string') continue
    const limpa = tag.trim().toLowerCase().replace(/^#/, '').replace(/\s+/g, '-').slice(0, LIMITES_PROMPT.tag)
    if (limpa) vistas.add(limpa)
    if (vistas.size >= LIMITES_PROMPT.tags) break
  }
  return [...vistas]
}

/** Sem acento e minúsculo, para a busca achar "funcao" em "função". */
function dobrar(texto: string): string {
  return texto.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
}

/** Busca por nome, tags, descrição e texto, nessa ordem de peso. Consulta vazia mantém a ordem. */
export function buscarPrompts<T extends Pick<Prompt, 'nome' | 'descricao' | 'tags' | 'texto'>>(prompts: readonly T[], consulta: string): T[] {
  const termos = dobrar(consulta).split(/\s+/).filter(Boolean)
  if (termos.length === 0) return [...prompts]
  const pontuados: { prompt: T; pontos: number; ordem: number }[] = []
  prompts.forEach((prompt, ordem) => {
    const nome = dobrar(prompt.nome)
    const tags = prompt.tags.map(dobrar)
    const descricao = dobrar(prompt.descricao)
    const texto = dobrar(prompt.texto)
    let pontos = 0
    for (const termo of termos) {
      const termoSemHash = termo.replace(/^#/, '')
      if (nome.startsWith(termo)) pontos += 8
      else if (nome.includes(termo)) pontos += 5
      else if (tags.some((t) => t.startsWith(termoSemHash))) pontos += 4
      else if (descricao.includes(termo)) pontos += 2
      else if (texto.includes(termo)) pontos += 1
      else return
    }
    pontuados.push({ prompt, pontos, ordem })
  })
  return pontuados.sort((a, b) => b.pontos - a.pontos || a.ordem - b.ordem).map((p) => p.prompt)
}

/* ───────────── Arquivo para compartilhar ───────────── */

export const FORMATO_ARQUIVO = 'bigorna-prompts'

export interface ArquivoPrompts {
  formato: typeof FORMATO_ARQUIVO
  versao: 1
  prompts: { nome: string; descricao: string; atalho: string; tags: string[]; texto: string }[]
}

/** O que vai para o arquivo: sem id, projeto nem datas (quem importa escolhe onde entra). */
export function paraArquivo(prompts: readonly Prompt[]): ArquivoPrompts {
  return {
    formato: FORMATO_ARQUIVO,
    versao: 1,
    prompts: prompts.map(({ nome, descricao, atalho, tags, texto }) => ({ nome, descricao, atalho, tags, texto }))
  }
}

/**
 * Lê um arquivo de prompts vindo de outra pessoa. Só aceita o formato da
 * Bigorna; campos estranhos são ignorados e o que passa do limite é cortado.
 * Atalho importado que não serve vira "sem atalho" em vez de recusar tudo.
 */
export function lerArquivoPrompts(conteudo: string): Omit<NovoPrompt, 'projetoId'>[] {
  let dados: unknown
  try {
    dados = JSON.parse(conteudo.replace(/^\uFEFF/, ''))
  } catch {
    throw new Error('O arquivo não é um JSON válido')
  }
  if (!dados || typeof dados !== 'object') throw new Error('O arquivo não é de prompts da Bigorna')
  const arquivo = dados as Record<string, unknown>
  if (arquivo.formato !== FORMATO_ARQUIVO || !Array.isArray(arquivo.prompts)) throw new Error('O arquivo não é de prompts da Bigorna')
  if (arquivo.versao !== 1) throw new Error('Este arquivo é de uma versão mais nova da Bigorna')
  if (arquivo.prompts.length > LIMITES_PROMPT.importar) throw new Error(`O arquivo tem mais de ${LIMITES_PROMPT.importar} prompts`)

  const lidos: Omit<NovoPrompt, 'projetoId'>[] = []
  for (const item of arquivo.prompts as unknown[]) {
    if (!item || typeof item !== 'object') continue
    const p = item as Record<string, unknown>
    const nome = typeof p.nome === 'string' ? p.nome.trim().slice(0, LIMITES_PROMPT.nome) : ''
    const texto = typeof p.texto === 'string' ? p.texto.replace(/\r\n/g, '\n').trim().slice(0, LIMITES_PROMPT.texto) : ''
    if (!nome || !texto) continue
    lidos.push({
      nome,
      texto,
      descricao: typeof p.descricao === 'string' ? p.descricao.trim().slice(0, LIMITES_PROMPT.descricao) : '',
      atalho: typeof p.atalho === 'string' ? (normalizarAtalho(p.atalho) ?? '') : '',
      tags: Array.isArray(p.tags) ? normalizarTags(p.tags) : []
    })
  }
  if (lidos.length === 0) throw new Error('Nenhum prompt com nome e texto no arquivo')
  return lidos
}
