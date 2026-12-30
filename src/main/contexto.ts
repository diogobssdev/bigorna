import { existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, renameSync, statSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join, relative, resolve, sep } from 'node:path'
import { isDeepStrictEqual } from 'node:util'
import {
  CHAVES_MCP_CONFIG,
  LIMITES_CONTEXTO,
  NOME_MCP,
  type AprovacoesMcp,
  type ArquivoContexto,
  type ContextoProjeto,
  type DeteccaoProjeto,
  type McpDeFora,
  type Projeto
} from '../shared/api'
import { ErroKanban, listarProjetos } from './kanban'

/**
 * Leitura e escrita dos arquivos de contexto do Claude Code (CLAUDE.md,
 * regras e subagentes) dentro das pastas de projeto cadastradas. Nenhum
 * outro arquivo da máquina passa por aqui.
 */

const PRINCIPAIS = ['CLAUDE.md', '.claude/CLAUDE.md', 'CLAUDE.local.md'] as const
const PASTA_REGRAS = '.claude/rules'
const PASTA_AGENTES = '.claude/agents'
const ARQ_MCP = '.mcp.json'
const ARQ_CONFIG_LOCAL = '.claude/settings.local.json'
const ARQ_CONFIG = '.claude/settings.json'

function projetoOuErro(projetoId: unknown): Projeto {
  const projeto = listarProjetos().find((p) => p.id === projetoId)
  if (!projeto) throw new ErroKanban('Projeto não encontrado')
  if (!existsSync(projeto.pasta)) throw new ErroKanban(`A pasta ${projeto.pasta} não existe mais`)
  return projeto
}

/** Só estes caminhos podem ser escritos: os três principais, regras e agentes. */
function caminhoPermitido(caminho: unknown): string {
  if (typeof caminho !== 'string') throw new ErroKanban('Caminho inválido')
  if ((PRINCIPAIS as readonly string[]).includes(caminho)) return caminho
  if (caminho === ARQ_MCP || caminho === ARQ_CONFIG_LOCAL) return caminho
  const partes = caminho.split('/')
  const pasta = partes.slice(0, -1).join('/')
  const arquivo = partes.at(-1) ?? ''
  const nome = arquivo.replace(/\.md$/, '')
  if (
    (pasta === PASTA_REGRAS || pasta === PASTA_AGENTES) &&
    arquivo.endsWith('.md') &&
    LIMITES_CONTEXTO.nomeArquivo.test(nome)
  ) {
    return caminho
  }
  throw new ErroKanban('Só dá para salvar CLAUDE.md, CLAUDE.local.md, regras, agentes e MCPs do projeto')
}

/** Garante que o caminho final, seguindo atalhos e links, ainda está dentro do projeto. */
function absolutoDentro(projeto: Projeto, caminho: string): string {
  const raiz = realpathSync(projeto.pasta)
  const alvo = resolve(raiz, ...caminho.split('/'))
  let existente = alvo
  while (!existsSync(existente)) existente = dirname(existente)
  const real = realpathSync(existente)
  const rel = relative(raiz, real)
  if (rel.startsWith('..') || resolve(raiz, rel) !== real) throw new ErroKanban('Caminho fora do projeto')
  if (!(real + sep).startsWith(raiz + sep) && real !== raiz) throw new ErroKanban('Caminho fora do projeto')
  return alvo
}

function ler(projeto: Projeto, caminho: string): ArquivoContexto {
  const absoluto = absolutoDentro(projeto, caminho)
  if (!existsSync(absoluto)) return { caminho, conteudo: '', existe: false }
  const info = statSync(absoluto)
  if (!info.isFile()) return { caminho, conteudo: '', existe: false }
  if (info.size > LIMITES_CONTEXTO.bytesPorArquivo) {
    throw new ErroKanban(`${caminho} é grande demais para o editor (${Math.round(info.size / 1024)} KB)`)
  }
  return { caminho, conteudo: readFileSync(absoluto, 'utf8'), existe: true }
}

function listarPasta(projeto: Projeto, pasta: string): ArquivoContexto[] {
  const absoluta = absolutoDentro(projeto, pasta)
  if (!existsSync(absoluta)) return []
  return readdirSync(absoluta, { withFileTypes: true })
    .filter((e) => e.isFile() && e.name.endsWith('.md') && LIMITES_CONTEXTO.nomeArquivo.test(e.name.slice(0, -3)))
    .slice(0, 100)
    .map((e) => ler(projeto, `${pasta}/${e.name}`))
}

function lerJson(arquivo: string): Record<string, unknown> | null {
  try {
    const lido: unknown = JSON.parse(readFileSync(arquivo, 'utf8'))
    return typeof lido === 'object' && lido !== null ? (lido as Record<string, unknown>) : null
  } catch {
    return null
  }
}

/** Sugestões de Stack e Comandos a partir dos arquivos de build mais comuns. */
function detectar(pasta: string): DeteccaoProjeto {
  const stack = new Set<string>()
  const comandos: string[] = []

  const pacote = lerJson(join(pasta, 'package.json'))
  if (pacote) {
    const deps = {
      ...((pacote.dependencies as Record<string, string> | undefined) ?? {}),
      ...((pacote.devDependencies as Record<string, string> | undefined) ?? {})
    }
    const conhecidas: [string, string][] = [
      ['typescript', 'TypeScript'],
      ['react', 'React'],
      ['next', 'Next.js'],
      ['vue', 'Vue'],
      ['svelte', 'Svelte'],
      ['electron', 'Electron'],
      ['vite', 'Vite'],
      ['express', 'Express'],
      ['fastify', 'Fastify'],
      ['@nestjs/core', 'NestJS'],
      ['tailwindcss', 'Tailwind'],
      ['prisma', 'Prisma'],
      ['drizzle-orm', 'Drizzle'],
      ['jest', 'Jest'],
      ['vitest', 'Vitest']
    ]
    stack.add('Node.js')
    for (const [dep, nome] of conhecidas) if (dep in deps) stack.add(nome)
    const gerenciador = existsSync(join(pasta, 'pnpm-lock.yaml')) ? 'pnpm' : existsSync(join(pasta, 'yarn.lock')) ? 'yarn' : 'npm'
    const scripts = (pacote.scripts as Record<string, string> | undefined) ?? {}
    for (const nome of Object.keys(scripts).slice(0, 12)) {
      comandos.push(gerenciador === 'npm' && nome !== 'test' && nome !== 'start' ? `npm run ${nome}` : `${gerenciador} ${nome}`)
    }
  }

  if (existsSync(join(pasta, 'build.gradle.kts')) || existsSync(join(pasta, 'build.gradle'))) {
    stack.add('Gradle')
    const gradle = ['build.gradle.kts', 'build.gradle']
      .map((f) => join(pasta, f))
      .filter(existsSync)
      .map((f) => readFileSync(f, 'utf8'))
      .join('\n')
    if (/kotlin/i.test(gradle)) stack.add('Kotlin')
    if (/spring/i.test(gradle)) stack.add('Spring Boot')
    const gradlew = existsSync(join(pasta, 'gradlew.bat')) ? '.\\gradlew' : 'gradle'
    comandos.push(`${gradlew} build`, `${gradlew} test`)
  }
  if (existsSync(join(pasta, 'pom.xml'))) {
    stack.add('Maven')
    comandos.push('mvn test')
  }
  if (existsSync(join(pasta, 'pyproject.toml')) || existsSync(join(pasta, 'requirements.txt'))) stack.add('Python')
  if (existsSync(join(pasta, 'Cargo.toml'))) {
    stack.add('Rust')
    comandos.push('cargo build', 'cargo test')
  }
  if (existsSync(join(pasta, 'go.mod'))) {
    stack.add('Go')
    comandos.push('go test ./...')
  }
  if (['docker-compose.yml', 'docker-compose.yaml', 'compose.yml', 'compose.yaml'].some((f) => existsSync(join(pasta, f)))) {
    stack.add('Docker')
    comandos.push('docker compose up -d')
  }

  return { stack: [...stack], comandos }
}

/* ───────────── MCPs ───────────── */

function objetoJson(texto: string, caminho: string): Record<string, unknown> {
  let lido: unknown
  try {
    lido = JSON.parse(texto)
  } catch {
    throw new ErroKanban(`${caminho} não é um JSON válido`)
  }
  if (typeof lido !== 'object' || lido === null || Array.isArray(lido)) throw new ErroKanban(`${caminho} precisa ser um objeto JSON`)
  return lido as Record<string, unknown>
}

/** .mcp.json: só servidores com nome simples, cada um um objeto. */
function validarMcp(texto: string): void {
  const raiz = objetoJson(texto, ARQ_MCP)
  const servidores = raiz.mcpServers
  if (servidores === undefined) return
  if (typeof servidores !== 'object' || servidores === null || Array.isArray(servidores)) {
    throw new ErroKanban('mcpServers precisa ser um objeto')
  }
  for (const [nome, def] of Object.entries(servidores)) {
    if (!NOME_MCP.test(nome)) throw new ErroKanban(`Nome de servidor inválido: ${nome}`)
    if (typeof def !== 'object' || def === null || Array.isArray(def)) throw new ErroKanban(`Servidor ${nome} inválido`)
  }
}

/**
 * settings.local.json também guarda permissões e hooks. A Bigorna só pode mexer
 * no liga e desliga de MCP: qualquer outra chave diferente do que está no disco
 * é recusada, venha o pedido de onde vier.
 */
function validarConfigLocal(texto: string, atual: string): void {
  const nova = objetoJson(texto, ARQ_CONFIG_LOCAL)
  const antiga = atual.trim() ? objetoJson(atual, ARQ_CONFIG_LOCAL) : {}
  const chaves = new Set([...Object.keys(nova), ...Object.keys(antiga)])
  for (const chave of chaves) {
    if ((CHAVES_MCP_CONFIG as readonly string[]).includes(chave)) continue
    if (!isDeepStrictEqual(nova[chave], antiga[chave])) {
      throw new ErroKanban(`A Bigorna só muda o liga e desliga de MCPs no ${ARQ_CONFIG_LOCAL} (mudou: ${chave})`)
    }
  }
  if (nova.enableAllProjectMcpServers !== undefined && typeof nova.enableAllProjectMcpServers !== 'boolean') {
    throw new ErroKanban('enableAllProjectMcpServers precisa ser verdadeiro ou falso')
  }
  for (const chave of ['enabledMcpjsonServers', 'disabledMcpjsonServers'] as const) {
    const lista = nova[chave]
    if (lista === undefined) continue
    if (!Array.isArray(lista) || !lista.every((n) => typeof n === 'string' && NOME_MCP.test(n))) {
      throw new ErroKanban(`${chave} precisa ser uma lista de nomes de servidor`)
    }
  }
}

/** Arquivo de configuração do Claude Code (fora do projeto), respeitando CLAUDE_CONFIG_DIR. */
function arquivoConfigClaude(): string {
  const pasta = process.env.CLAUDE_CONFIG_DIR
  return pasta ? join(pasta, '.claude.json') : join(homedir(), '.claude.json')
}

/** URL sem usuário, senha, query nem fragmento: token costuma morar ali. */
function urlSegura(url: string): string {
  try {
    const u = new URL(url)
    return `${u.protocol}//${u.host}${u.pathname}`
  } catch {
    return '(URL inválida)'
  }
}

function resumirServidores(servidores: unknown, escopo: McpDeFora['escopo']): McpDeFora[] {
  if (typeof servidores !== 'object' || servidores === null) return []
  return Object.entries(servidores as Record<string, unknown>)
    .slice(0, 100)
    .map(([nome, def]): McpDeFora => {
      const d = (typeof def === 'object' && def !== null ? def : {}) as Record<string, unknown>
      const comando = typeof d.command === 'string' ? d.command : ''
      const args = Array.isArray(d.args) ? d.args.filter((a): a is string => typeof a === 'string') : []
      const tipo = typeof d.type === 'string' ? d.type : comando ? 'stdio' : 'http'
      const alvo = comando ? [comando, ...args].join(' ') : typeof d.url === 'string' ? urlSegura(d.url) : ''
      return { nome: nome.slice(0, 64), escopo, tipo, alvo: alvo.slice(0, 300) }
    })
}

const mesmaPasta = (a: string, b: string): boolean =>
  resolve(a).replace(/\\/g, '/').toLowerCase() === resolve(b).replace(/\\/g, '/').toLowerCase()

/**
 * Do ~/.claude.json só saem nome, tipo e alvo dos servidores (de usuário e
 * locais deste projeto) e as aprovações do .mcp.json. O resto do arquivo
 * (conta, histórico, env e headers dos servidores) é descartado na hora.
 * Os tokens de login do Claude não moram nele.
 */
function lerConfigClaude(pasta: string): { mcpsDeFora: McpDeFora[]; aprovacoesLocais: AprovacoesMcp } {
  const vazio = { mcpsDeFora: [], aprovacoesLocais: { ligados: [], desligados: [] } }
  const arquivo = arquivoConfigClaude()
  if (!existsSync(arquivo) || statSync(arquivo).size > 32 * 1024 * 1024) return vazio
  const raiz = lerJson(arquivo)
  if (!raiz) return vazio
  const projetos = (typeof raiz.projects === 'object' && raiz.projects !== null ? raiz.projects : {}) as Record<string, unknown>
  const chave = Object.keys(projetos).find((k) => mesmaPasta(k, pasta))
  const local = (chave ? projetos[chave] : {}) as Record<string, unknown>
  const nomes = (lista: unknown): string[] =>
    Array.isArray(lista) ? lista.filter((n): n is string => typeof n === 'string' && NOME_MCP.test(n)) : []
  return {
    mcpsDeFora: [...resumirServidores(raiz.mcpServers, 'usuario'), ...resumirServidores(local?.mcpServers, 'local')],
    aprovacoesLocais: { ligados: nomes(local?.enabledMcpjsonServers), desligados: nomes(local?.disabledMcpjsonServers) }
  }
}

export function lerContexto(projetoId: unknown): ContextoProjeto {
  const projeto = projetoOuErro(projetoId)
  return {
    projeto,
    principais: PRINCIPAIS.map((c) => ler(projeto, c)),
    regras: listarPasta(projeto, PASTA_REGRAS),
    agentes: listarPasta(projeto, PASTA_AGENTES),
    deteccao: detectar(projeto.pasta),
    mcp: ler(projeto, ARQ_MCP),
    configLocal: ler(projeto, ARQ_CONFIG_LOCAL),
    configCompartilhada: ler(projeto, ARQ_CONFIG),
    ...lerConfigClaude(projeto.pasta)
  }
}

/** Um arquivo de contexto do projeto (vazio se não existe). */
export function lerArquivoContexto(projetoId: unknown, caminho: (typeof PRINCIPAIS)[number]): ArquivoContexto {
  return ler(projetoOuErro(projetoId), caminho)
}

export function salvarContexto(projetoId: unknown, caminho: unknown, conteudo: unknown): void {
  const projeto = projetoOuErro(projetoId)
  const permitido = caminhoPermitido(caminho)
  if (typeof conteudo !== 'string') throw new ErroKanban('Conteúdo inválido')
  if (Buffer.byteLength(conteudo, 'utf8') > LIMITES_CONTEXTO.bytesPorArquivo) throw new ErroKanban('Arquivo grande demais')
  const absoluto = absolutoDentro(projeto, permitido)
  if (permitido === ARQ_MCP) validarMcp(conteudo)
  if (permitido === ARQ_CONFIG_LOCAL) validarConfigLocal(conteudo, existsSync(absoluto) ? readFileSync(absoluto, 'utf8') : '')
  mkdirSync(dirname(absoluto), { recursive: true })
  // Grava num temporário e troca: um arquivo pela metade nunca fica no disco.
  const temporario = `${absoluto}.bigorna-${process.pid}.tmp`
  writeFileSync(temporario, conteudo, 'utf8')
  renameSync(temporario, absoluto)
}
