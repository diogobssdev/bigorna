import type { AprovacoesMcp } from '../../shared/api'

/**
 * Servidores MCP do projeto: o .mcp.json diz quais existem, e as listas
 * enabledMcpjsonServers e disabledMcpjsonServers dizem quais o Claude Code
 * liga. Tudo puro: o texto novo vai para a prévia do diff antes de gravar.
 */

export interface ServidorMcp {
  nome: string
  tipo: 'stdio' | 'http' | 'sse'
  /** Comando com argumentos, ou a URL. */
  alvo: string
  /** Variáveis com valor escrito direto no arquivo, em vez de ${VAR}: segredo no Git. */
  valoresSoltos: string[]
}

export type EstadoMcp = 'ligado' | 'desligado' | 'pergunta'

type Objeto = Record<string, unknown>

const ehObjeto = (v: unknown): v is Objeto => typeof v === 'object' && v !== null && !Array.isArray(v)

function lerObjeto(texto: string): Objeto | null {
  if (!texto.trim()) return {}
  try {
    const lido: unknown = JSON.parse(texto)
    return ehObjeto(lido) ? lido : null
  } catch {
    return null
  }
}

/* ───────────── edição cirúrgica do JSON ─────────────
 * Em vez de reescrever o arquivo inteiro (o que mudaria a formatação de tudo e
 * sujaria o diff), acha o trecho exato de cada propriedade e troca só ele.
 */

interface Propriedade {
  chave: string
  inicioChave: number
  inicioValor: number
  fimValor: number
}

interface ObjetoNoTexto {
  abre: number
  fecha: number
  props: Propriedade[]
}

const ESPACO = /\s/

function pularEspaco(t: string, i: number): number {
  while (i < t.length && ESPACO.test(t[i])) i++
  return i
}

function fimDaString(t: string, i: number): number {
  for (let j = i + 1; j < t.length; j++) {
    if (t[j] === '\\') j++
    else if (t[j] === '"') return j + 1
  }
  throw new Error('string sem fim')
}

function fimDoValor(t: string, i: number): number {
  if (t[i] === '"') return fimDaString(t, i)
  if (t[i] === '{' || t[i] === '[') {
    let nivel = 0
    for (let j = i; j < t.length; j++) {
      if (t[j] === '"') j = fimDaString(t, j) - 1
      else if (t[j] === '{' || t[j] === '[') nivel++
      else if (t[j] === '}' || t[j] === ']') {
        nivel--
        if (nivel === 0) return j + 1
      }
    }
    throw new Error('objeto sem fim')
  }
  let j = i
  while (j < t.length && !/[,}\]\s]/.test(t[j])) j++
  return j
}

function objetoEm(t: string, abre: number): ObjetoNoTexto {
  const props: Propriedade[] = []
  let i = pularEspaco(t, abre + 1)
  while (t[i] !== '}') {
    const inicioChave = i
    const fimChave = fimDaString(t, i)
    const chave = JSON.parse(t.slice(i, fimChave)) as string
    i = pularEspaco(t, fimChave)
    i = pularEspaco(t, i + 1) // ':'
    const fimValor = fimDoValor(t, i)
    props.push({ chave, inicioChave, inicioValor: i, fimValor })
    i = pularEspaco(t, fimValor)
    if (t[i] === ',') i = pularEspaco(t, i + 1)
  }
  return { abre, fecha: i, props }
}

/** Recuo da linha onde está a posição. */
function recuoDaLinha(t: string, pos: number): string {
  const inicio = t.lastIndexOf('\n', pos - 1) + 1
  return /^[ \t]*/.exec(t.slice(inicio))?.[0] ?? ''
}

/** Um nível de recuo do arquivo (tab, 2 ou 4 espaços). */
function passoDeRecuo(t: string): string {
  const linha = /^([ \t]+)"/m.exec(t)
  return linha ? (linha[1].startsWith('\t') ? '\t' : linha[1]) : '  '
}

/** Valor em JSON já recuado para morar na linha de quem o contém. */
function valorJson(valor: unknown, recuoBase: string, passo: string): string {
  if (Array.isArray(valor) && valor.every((v) => typeof v === 'string')) {
    return `[${valor.map((v) => JSON.stringify(v)).join(', ')}]`
  }
  return JSON.stringify(valor, null, passo).replace(/\n/g, `\n${recuoBase}`)
}

function trocar(t: string, inicio: number, fim: number, novo: string): string {
  return t.slice(0, inicio) + novo + t.slice(fim)
}

/** Define (ou cria) uma propriedade no objeto. */
function definir(t: string, obj: ObjetoNoTexto, chave: string, valor: unknown): string {
  const passo = passoDeRecuo(t)
  const existente = obj.props.find((p) => p.chave === chave)
  if (existente) {
    return trocar(t, existente.inicioValor, existente.fimValor, valorJson(valor, recuoDaLinha(t, existente.inicioChave), passo))
  }
  const ultima = obj.props.at(-1)
  if (ultima) {
    const recuo = recuoDaLinha(t, ultima.inicioChave)
    return trocar(t, ultima.fimValor, ultima.fimValor, `,\n${recuo}${JSON.stringify(chave)}: ${valorJson(valor, recuo, passo)}`)
  }
  const base = recuoDaLinha(t, obj.abre)
  const recuo = base + passo
  return trocar(t, obj.abre, obj.fecha + 1, `{\n${recuo}${JSON.stringify(chave)}: ${valorJson(valor, recuo, passo)}\n${base}}`)
}

/** Tira uma propriedade com a vírgula certa. */
function tirar(t: string, obj: ObjetoNoTexto, chave: string): string {
  const indice = obj.props.findIndex((p) => p.chave === chave)
  if (indice < 0) return t
  const prop = obj.props[indice]
  const anterior = obj.props[indice - 1]
  const seguinte = obj.props[indice + 1]
  if (anterior) return trocar(t, anterior.fimValor, prop.fimValor, '')
  if (seguinte) return trocar(t, prop.inicioChave, seguinte.inicioChave, '')
  return trocar(t, obj.abre + 1, obj.fecha, '')
}

/** Texto do arquivo (vazio vira {}) e o objeto raiz localizado nele. */
function raizDoTexto(texto: string): { t: string; raiz: ObjetoNoTexto } | null {
  const t = texto.trim() ? texto : '{}\n'
  if (!lerObjeto(t)) return null
  try {
    return { t, raiz: objetoEm(t, t.indexOf('{')) }
  } catch {
    return null
  }
}

/** Valor que puxa do ambiente (${VAR}, "Bearer ${TOKEN}") não guarda o segredo no arquivo. */
export const referencia = (valor: unknown): boolean => typeof valor === 'string' && /\$\{[A-Za-z_][A-Za-z0-9_]*(:-[^}]*)?\}/.test(valor)

export function lerServidores(texto: string): { servidores: ServidorMcp[]; invalido: boolean } {
  const raiz = lerObjeto(texto)
  if (!raiz) return { servidores: [], invalido: true }
  const mapa = ehObjeto(raiz.mcpServers) ? raiz.mcpServers : {}
  const servidores = Object.entries(mapa).map(([nome, def]): ServidorMcp => {
    const d = ehObjeto(def) ? def : {}
    const comando = typeof d.command === 'string' ? d.command : ''
    const args = Array.isArray(d.args) ? d.args.filter((a): a is string => typeof a === 'string') : []
    const tipo = d.type === 'http' || d.type === 'sse' ? d.type : comando ? 'stdio' : 'http'
    const soltos = (campo: unknown): string[] =>
      ehObjeto(campo) ? Object.entries(campo).filter(([, v]) => !referencia(v)).map(([k]) => k) : []
    return {
      nome,
      tipo,
      alvo: comando ? [comando, ...args].join(' ') : typeof d.url === 'string' ? d.url : '',
      valoresSoltos: [...soltos(d.env), ...soltos(d.headers)]
    }
  })
  return { servidores, invalido: false }
}

function listaDe(objeto: Objeto | null, chave: string): string[] {
  const valor = objeto?.[chave]
  return Array.isArray(valor) ? valor.filter((n): n is string => typeof n === 'string') : []
}

/**
 * Desligado em qualquer lugar vence; depois, ligado em qualquer lugar.
 * Sem nenhum dos dois, o Claude Code pergunta ao abrir se você confia.
 */
export function estadoDoServidor(nome: string, configs: string[], aprovacoes: AprovacoesMcp): EstadoMcp {
  const objetos = configs.map(lerObjeto)
  if (aprovacoes.desligados.includes(nome) || objetos.some((o) => listaDe(o, 'disabledMcpjsonServers').includes(nome))) {
    return 'desligado'
  }
  if (
    aprovacoes.ligados.includes(nome) ||
    objetos.some((o) => o?.enableAllProjectMcpServers === true || listaDe(o, 'enabledMcpjsonServers').includes(nome))
  ) {
    return 'ligado'
  }
  return 'pergunta'
}

/** Novo settings.local.json com o servidor ligado ou desligado. O resto do arquivo fica igual, byte a byte. */
export function alternarServidor(textoLocal: string, nome: string, ligar: boolean): string | null {
  const lido = raizDoTexto(textoLocal)
  const objeto = lerObjeto(textoLocal)
  if (!lido || !objeto) return null
  let t = lido.t
  const listas: [string, string[]][] = [
    ['enabledMcpjsonServers', listaDe(objeto, 'enabledMcpjsonServers').filter((n) => n !== nome)],
    ['disabledMcpjsonServers', listaDe(objeto, 'disabledMcpjsonServers').filter((n) => n !== nome)]
  ]
  listas[ligar ? 0 : 1][1].push(nome)
  for (const [chave, lista] of listas) {
    // Relocaliza a cada passo: a edição anterior mudou as posições.
    const raiz = objetoEm(t, t.indexOf('{'))
    t = lista.length ? definir(t, raiz, chave, lista) : tirar(t, raiz, chave)
  }
  return t.endsWith('\n') ? t : t + '\n'
}

export interface NovoServidor {
  nome: string
  tipo: 'stdio' | 'http'
  comando: string
  args: string
  url: string
  /** Uma por linha, CHAVE=valor. */
  env: string
}

/** Objeto mcpServers localizado no texto (criado vazio se faltar). */
function servidoresNoTexto(texto: string): { t: string; obj: ObjetoNoTexto } | null {
  const lido = raizDoTexto(texto)
  if (!lido) return null
  let t = lido.t
  let prop = lido.raiz.props.find((p) => p.chave === 'mcpServers')
  if (!prop) {
    t = definir(t, lido.raiz, 'mcpServers', {})
    prop = objetoEm(t, t.indexOf('{')).props.find((p) => p.chave === 'mcpServers')
  }
  if (!prop || t[prop.inicioValor] !== '{') return null
  return { t, obj: objetoEm(t, prop.inicioValor) }
}

export function adicionarServidor(textoMcp: string, novo: NovoServidor): string | null {
  const alvo = servidoresNoTexto(textoMcp)
  if (!alvo) return null
  const env = Object.fromEntries(
    novo.env
      .split('\n')
      .map((l) => /^\s*([A-Za-z_][A-Za-z0-9_-]*)\s*=\s*(.*?)\s*$/.exec(l))
      .filter((m): m is RegExpExecArray => m !== null)
      .map((m) => [m[1], m[2]])
  )
  const def: Objeto =
    novo.tipo === 'stdio'
      ? { command: novo.comando.trim(), args: novo.args.split(/\s+/).filter(Boolean) }
      : { type: 'http', url: novo.url.trim() }
  if (Object.keys(env).length) def[novo.tipo === 'stdio' ? 'env' : 'headers'] = env
  const t = definir(alvo.t, alvo.obj, novo.nome, def)
  return t.endsWith('\n') ? t : t + '\n'
}

export function removerServidor(textoMcp: string, nome: string): string | null {
  const alvo = servidoresNoTexto(textoMcp)
  if (!alvo) return null
  return tirar(alvo.t, alvo.obj, nome)
}
