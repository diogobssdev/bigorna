import { copyFileSync, existsSync, lstatSync, mkdtempSync, readdirSync, rmSync, rmdirSync, unlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, isAbsolute, join, relative, resolve } from 'node:path'
import { rodarGit } from './rodarGit'

/**
 * O git dos checkpoints, sem banco nem Electron (testado em Node puro).
 *
 * Um checkpoint é um commit comum guardado numa ref própria
 * (refs/bigorna/checkpoints/...), montado com um índice temporário: o índice
 * de quem usa, a pasta de trabalho, as branches e o stash ficam como estavam.
 * Não usamos `git stash create` porque ele ignora arquivos novos (não
 * rastreados) e devolve um commit solto que o `gc` pode apagar.
 */

export const PREFIXO_REF = 'refs/bigorna/checkpoints/'

/** Autor fixo: o commit do checkpoint não finge ser da pessoa e não depende do user.name dela. */
const IDENTIDADE = {
  GIT_AUTHOR_NAME: 'Bigorna',
  GIT_AUTHOR_EMAIL: 'bigorna@localhost',
  GIT_COMMITTER_NAME: 'Bigorna',
  GIT_COMMITTER_EMAIL: 'bigorna@localhost'
}

/** Caminho com *, ? ou [ é nome de arquivo, não padrão. */
const LITERAL = { GIT_LITERAL_PATHSPECS: '1' }

export interface Foto {
  commit: string
  arvore: string
  /** Commit em que a branch estava (null num repositório ainda sem commits). */
  head: string | null
  ref: string
}

export type StatusMudanca = 'A' | 'M' | 'D' | 'T'

export interface Mudanca {
  status: StatusMudanca
  caminho: string
}

/** Raiz do repositório da pasta, ou null se ela não estiver num. */
export async function raizDoRepo(pasta: string): Promise<string | null> {
  if (!existsSync(pasta)) return null
  try {
    const raiz = await rodarGit(pasta, ['rev-parse', '--show-toplevel'], { timeout: 15_000 })
    return raiz ? resolve(raiz) : null
  } catch {
    return null
  }
}

export async function commitAtual(raiz: string): Promise<string | null> {
  try {
    return (await rodarGit(raiz, ['rev-parse', '-q', '--verify', 'HEAD^{commit}'])) || null
  } catch {
    return null
  }
}

/**
 * Roda com um índice só nosso. Copiar o índice real aproveita o cache de
 * datas e tamanhos: o `add -A` só relê os arquivos que mudaram.
 */
async function comIndiceTemporario<T>(raiz: string, copiarReal: boolean, trabalho: (env: Record<string, string>) => Promise<T>): Promise<T> {
  const pasta = mkdtempSync(join(tmpdir(), 'bigorna-indice-'))
  const indice = join(pasta, 'index')
  try {
    if (copiarReal) {
      const real = await rodarGit(raiz, ['rev-parse', '--path-format=absolute', '--git-path', 'index'])
      if (existsSync(real)) copyFileSync(real, indice)
    }
    return await trabalho({ GIT_INDEX_FILE: indice })
  } finally {
    rmSync(pasta, { recursive: true, force: true })
  }
}

/** Árvore com tudo que está na pasta agora: rastreado, mudado e novo (o .gitignore vale). */
export function arvoreAtual(raiz: string): Promise<string> {
  return comIndiceTemporario(raiz, true, async (env) => {
    await rodarGit(raiz, ['add', '-A'], { env, timeout: 120_000 })
    return rodarGit(raiz, ['write-tree'], { env })
  })
}

/**
 * A árvore base com só estes caminhos trazidos da pasta. É o que fica de
 * referência depois de aprovar parte dos arquivos de uma tarefa.
 */
export function arvoreComCaminhos(raiz: string, base: string, caminhos: string[]): Promise<string> {
  return comIndiceTemporario(raiz, false, async (env) => {
    await rodarGit(raiz, ['read-tree', base], { env })
    if (caminhos.length > 0) {
      await rodarGit(raiz, ['add', '-A', '--pathspec-from-file=-', '--pathspec-file-nul'], {
        env: { ...env, ...LITERAL },
        entrada: caminhos.join('\0'),
        timeout: 120_000
      })
    }
    return rodarGit(raiz, ['write-tree'], { env })
  })
}

function novaRef(): string {
  const aleatorio = Math.random().toString(36).slice(2, 8)
  return `${PREFIXO_REF}${Date.now().toString(36)}-${aleatorio}`
}

/** Guarda uma árvore como commit numa ref própria. */
export async function guardarArvore(raiz: string, arvore: string, mensagem: string): Promise<Foto> {
  const head = await commitAtual(raiz)
  const commit = await rodarGit(raiz, ['commit-tree', arvore, ...(head ? ['-p', head] : []), '-F', '-'], {
    env: IDENTIDADE,
    entrada: `${mensagem}\n`
  })
  const ref = novaRef()
  // Valor antigo vazio: só cria, nunca sobrescreve uma ref que já exista.
  await rodarGit(raiz, ['update-ref', ref, commit, ''])
  return { commit, arvore, head, ref }
}

/** Checkpoint do estado atual da pasta inteira do repositório. */
export async function fotografar(raiz: string, mensagem: string): Promise<Foto> {
  return guardarArvore(raiz, await arvoreAtual(raiz), mensagem)
}

/** O que muda para ir da árvore `de` para a árvore `para`, sem detectar renomeação. */
export async function mudancasEntre(raiz: string, de: string, para: string): Promise<Mudanca[]> {
  if (de === para) return []
  const saida = await rodarGit(raiz, ['diff-tree', '-r', '-z', '--no-renames', '--name-status', de, para], { bruto: true })
  const partes = saida.split('\0').filter((p) => p !== '')
  const lista: Mudanca[] = []
  for (let i = 0; i + 1 < partes.length; i += 2) {
    const status = partes[i].charAt(0)
    if (status === 'A' || status === 'M' || status === 'D' || status === 'T') lista.push({ status, caminho: partes[i + 1] })
  }
  return lista
}

/** Caminho do git (barra normal) dentro da raiz; recusa qualquer coisa que saia dela. */
function dentroDaRaiz(raiz: string, caminho: string): string {
  const alvo = resolve(raiz, caminho)
  const rel = relative(raiz, alvo)
  if (!rel || rel.startsWith('..') || isAbsolute(rel)) throw new Error(`Caminho fora do repositório: ${caminho}`)
  return alvo
}

/** Pastas que ficaram vazias depois de apagar arquivos somem, até a raiz. */
function limparPastasVazias(raiz: string, arquivo: string): void {
  let pasta = dirname(arquivo)
  while (pasta !== raiz && relative(raiz, pasta) && !relative(raiz, pasta).startsWith('..')) {
    try {
      if (readdirSync(pasta).length > 0) return
      rmdirSync(pasta)
    } catch {
      return
    }
    pasta = dirname(pasta)
  }
}

export interface ResultadoVolta {
  restaurados: number
  apagados: number
}

/**
 * Deixa a pasta igual à árvore `alvo`, partindo de `atual` (a árvore do
 * estado de agora, já guardada num checkpoint por quem chama). Só toca nos
 * arquivos que diferem; HEAD, branches, índice real e arquivos ignorados
 * ficam como estão.
 */
export async function voltarPara(raiz: string, alvo: string, atual: string): Promise<ResultadoVolta> {
  const mudancas = await mudancasEntre(raiz, atual, alvo)
  const apagar = mudancas.filter((m) => m.status === 'D').map((m) => dentroDaRaiz(raiz, m.caminho))
  const escrever = mudancas.filter((m) => m.status !== 'D').map((m) => m.caminho)
  for (const caminho of escrever) dentroDaRaiz(raiz, caminho)

  // Apagar antes: um arquivo do alvo pode estar onde hoje há uma pasta.
  for (const arquivo of apagar) {
    try {
      if (lstatSync(arquivo, { throwIfNoEntry: false })) unlinkSync(arquivo)
    } catch (erro) {
      throw new Error(`Não consegui apagar ${relative(raiz, arquivo)}: ${erro instanceof Error ? erro.message : 'erro'}`)
    }
    limparPastasVazias(raiz, arquivo)
  }

  if (escrever.length > 0) {
    await comIndiceTemporario(raiz, false, async (env) => {
      await rodarGit(raiz, ['read-tree', alvo], { env })
      await rodarGit(raiz, ['checkout-index', '-f', '-z', '--stdin'], { env, entrada: escrever.join('\0'), timeout: 120_000 })
    })
  }
  return { restaurados: escrever.length, apagados: apagar.length }
}

/** Apaga as refs de checkpoints. Os objetos o próprio git recolhe depois (gc). */
export async function apagarRefs(raiz: string, refs: string[]): Promise<void> {
  const validas = refs.filter((ref) => ref.startsWith(PREFIXO_REF) && /^[a-z0-9/-]+$/.test(ref))
  if (validas.length === 0) return
  await rodarGit(raiz, ['update-ref', '--stdin'], { entrada: validas.map((ref) => `delete ${ref}\n`).join('') })
}

/** Árvore de um commit guardado, se ele ainda existir no repositório. */
export async function arvoreDoCommit(raiz: string, commit: string): Promise<string | null> {
  if (!/^[0-9a-f]{40,64}$/.test(commit)) return null
  try {
    return await rodarGit(raiz, ['rev-parse', '-q', '--verify', `${commit}^{tree}`])
  } catch {
    return null
  }
}

/** Diff de texto entre duas árvores, sem programas externos nem cores da configuração de quem usa. */
export function diffEntre(raiz: string, de: string, para: string, maxBytes = 8 * 1024 * 1024): Promise<string> {
  return rodarGit(
    raiz,
    [
      '-c',
      'core.quotePath=false',
      'diff',
      '--no-color',
      '--no-ext-diff',
      '--no-textconv',
      '--find-renames',
      '--src-prefix=a/',
      '--dst-prefix=b/',
      de,
      para
    ],
    { bruto: true, maxSaida: maxBytes, timeout: 60_000 }
  )
}

/**
 * Commita só estes caminhos, com a mensagem dada. Os hooks do git rodam
 * (nada de --no-verify), e o resto que estiver no índice fica onde está.
 * Devolve o hash do commit novo.
 */
export async function commitarCaminhos(raiz: string, caminhos: string[], mensagem: string): Promise<string> {
  if (caminhos.length === 0) throw new Error('Nenhum arquivo escolhido')
  const lista = caminhos.join('\0')
  // Arquivo que já saiu do disco e do índice (git rm) não casa com o `add`;
  // a remoção dele já está preparada e o commit abaixo a leva.
  // ls-files não lê caminhos da entrada: vão em lotes, para a linha de comando do Windows não estourar.
  const noIndice = new Set<string>()
  for (let i = 0; i < caminhos.length; i += 100) {
    const saida = await rodarGit(raiz, ['ls-files', '-z', '--', ...caminhos.slice(i, i + 100)], { env: LITERAL, bruto: true })
    for (const c of saida.split('\0')) if (c) noIndice.add(c)
  }
  const adicionar = caminhos.filter((c) => noIndice.has(c) || existsSync(dentroDaRaiz(raiz, c)))
  if (adicionar.length > 0) {
    await rodarGit(raiz, ['add', '-A', '--pathspec-from-file=-', '--pathspec-file-nul'], {
      env: LITERAL,
      entrada: adicionar.join('\0'),
      timeout: 120_000
    })
  }
  // A lista de caminhos ocupa a entrada padrão, então a mensagem vai por arquivo.
  const pasta = mkdtempSync(join(tmpdir(), 'bigorna-commit-'))
  const arquivoMensagem = join(pasta, 'mensagem.txt')
  try {
    writeFileSync(arquivoMensagem, `${mensagem.trim()}\n`, 'utf8')
    // --only: entra no commit só o que está nestes caminhos, mesmo com mais coisa no índice.
    await rodarGit(raiz, ['commit', '-q', '--only', '--pathspec-from-file=-', '--pathspec-file-nul', '-F', arquivoMensagem], {
      env: LITERAL,
      entrada: lista,
      timeout: 180_000
    })
  } finally {
    rmSync(pasta, { recursive: true, force: true })
  }
  return rodarGit(raiz, ['rev-parse', 'HEAD'])
}

/** git init na pasta, com a branch padrão da configuração de quem usa. */
export async function iniciarRepo(pasta: string): Promise<void> {
  await rodarGit(pasta, ['init', '-q'])
}
