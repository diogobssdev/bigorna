import { existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, renameSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join, relative, resolve, sep } from 'node:path'
import { LIMITES_CONTEXTO, type ArquivoContexto, type ContextoProjeto, type DeteccaoProjeto, type Projeto } from '../shared/api'
import { ErroKanban, listarProjetos } from './kanban'

/**
 * Leitura e escrita dos arquivos de contexto do Claude Code (CLAUDE.md,
 * regras e subagentes) dentro das pastas de projeto cadastradas. Nenhum
 * outro arquivo da máquina passa por aqui.
 */

const PRINCIPAIS = ['CLAUDE.md', '.claude/CLAUDE.md', 'CLAUDE.local.md'] as const
const PASTA_REGRAS = '.claude/rules'
const PASTA_AGENTES = '.claude/agents'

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
  throw new ErroKanban('Só dá para salvar CLAUDE.md, CLAUDE.local.md, regras e agentes do projeto')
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

export function lerContexto(projetoId: unknown): ContextoProjeto {
  const projeto = projetoOuErro(projetoId)
  return {
    projeto,
    principais: PRINCIPAIS.map((c) => ler(projeto, c)),
    regras: listarPasta(projeto, PASTA_REGRAS),
    agentes: listarPasta(projeto, PASTA_AGENTES),
    deteccao: detectar(projeto.pasta)
  }
}

export function salvarContexto(projetoId: unknown, caminho: unknown, conteudo: unknown): void {
  const projeto = projetoOuErro(projetoId)
  const permitido = caminhoPermitido(caminho)
  if (typeof conteudo !== 'string') throw new ErroKanban('Conteúdo inválido')
  if (Buffer.byteLength(conteudo, 'utf8') > LIMITES_CONTEXTO.bytesPorArquivo) throw new ErroKanban('Arquivo grande demais')
  const absoluto = absolutoDentro(projeto, permitido)
  mkdirSync(dirname(absoluto), { recursive: true })
  // Grava num temporário e troca: um arquivo pela metade nunca fica no disco.
  const temporario = `${absoluto}.bigorna-${process.pid}.tmp`
  writeFileSync(temporario, conteudo, 'utf8')
  renameSync(temporario, absoluto)
}
