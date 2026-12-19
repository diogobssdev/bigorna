/**
 * Leitura do diff do git (`git diff` entre duas árvores) em arquivos, trechos
 * e linhas. Puro: roda no main, no renderer e nos testes.
 */

export type TipoLinhaDiff = 'contexto' | 'entrou' | 'saiu'

export interface LinhaDiff {
  tipo: TipoLinhaDiff
  texto: string
  /** Número da linha no arquivo antes (null nas que entraram). */
  antes: number | null
  /** Número da linha no arquivo depois (null nas que saíram). */
  depois: number | null
}

export interface TrechoDiff {
  /** "@@ -10,6 +10,8 @@ função" */
  cabecalho: string
  linhas: LinhaDiff[]
}

export type EstadoArquivoDiff = 'criado' | 'alterado' | 'apagado' | 'renomeado'

export interface ArquivoDiff {
  /** Caminho depois (o de antes, se o arquivo foi apagado). Barras normais. */
  caminho: string
  /** Só em renomeados: de onde veio. */
  caminhoAntes: string | null
  estado: EstadoArquivoDiff
  binario: boolean
  entrou: number
  saiu: number
  trechos: TrechoDiff[]
  /** Linhas demais: os trechos vieram pela metade (as contagens continuam certas). */
  cortado: boolean
}

/** Por arquivo, quantas linhas de diff vão para a tela. O resto só conta. */
export const MAX_LINHAS_POR_ARQUIVO = 4000

/** Caminho entre aspas do git ("a\303\251.txt") volta a ser texto. */
export function desfazerAspas(valor: string): string {
  if (!valor.startsWith('"') || !valor.endsWith('"')) return valor
  const miolo = valor.slice(1, -1)
  const bytes: number[] = []
  const escapes: Record<string, number> = { n: 10, t: 9, r: 13, '"': 34, '\\': 92, a: 7, b: 8, f: 12, v: 11 }
  for (let i = 0; i < miolo.length; i++) {
    const c = miolo[i]
    if (c !== '\\') {
      for (const b of new TextEncoder().encode(c)) bytes.push(b)
      continue
    }
    const proximo = miolo[i + 1]
    if (/[0-7]/.test(proximo ?? '')) {
      bytes.push(parseInt(miolo.slice(i + 1, i + 4), 8))
      i += 3
    } else {
      bytes.push(escapes[proximo] ?? proximo.charCodeAt(0))
      i += 1
    }
  }
  return new TextDecoder().decode(new Uint8Array(bytes))
}

/** "a/x" ou "b/x" sem o prefixo; /dev/null vira null. */
function semPrefixo(valor: string): string | null {
  const limpo = desfazerAspas(valor.trim())
  if (limpo === '/dev/null') return null
  return limpo.replace(/^[ab]\//, '')
}

/**
 * Do cabeçalho "diff --git a/X b/X" tira X quando os dois lados são iguais
 * (o caso sem renomeação, que é o único em que o cabeçalho é a fonte).
 */
function caminhoDoCabecalho(resto: string): string | null {
  if (resto.startsWith('"')) {
    const m = /^("(?:[^"\\]|\\.)*") ("(?:[^"\\]|\\.)*"|\S.*)$/.exec(resto)
    return m ? semPrefixo(m[2]) : null
  }
  const n = (resto.length - 5) / 2
  if (!Number.isInteger(n) || n <= 0) return null
  const antes = resto.slice(2, 2 + n)
  const depois = resto.slice(5 + n)
  return resto.startsWith('a/') && resto.slice(2 + n, 5 + n) === ' b/' && antes === depois ? antes : null
}

const CABECALHO_TRECHO = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/

export function lerDiff(texto: string): ArquivoDiff[] {
  const arquivos: ArquivoDiff[] = []
  let atual: ArquivoDiff | null = null
  let trecho: TrechoDiff | null = null
  let linhaAntes = 0
  let linhaDepois = 0
  let mostradas = 0
  // Caminhos vindos do ---/+++, que valem mais que o cabeçalho.
  let deMenos: string | null | undefined
  let deMais: string | null | undefined

  const fechar = (): void => {
    if (!atual) return
    if (deMais) atual.caminho = deMais
    else if (deMais === null && deMenos) atual.caminho = deMenos
    if (deMenos === null) atual.estado = 'criado'
    if (deMais === null) atual.estado = 'apagado'
    if (atual.caminho) arquivos.push(atual)
    atual = null
    trecho = null
  }

  for (const linha of texto.split('\n')) {
    if (linha.startsWith('diff --git ')) {
      fechar()
      atual = {
        caminho: caminhoDoCabecalho(linha.slice('diff --git '.length)) ?? '',
        caminhoAntes: null,
        estado: 'alterado',
        binario: false,
        entrou: 0,
        saiu: 0,
        trechos: [],
        cortado: false
      }
      deMenos = undefined
      deMais = undefined
      mostradas = 0
      continue
    }
    if (!atual) continue
    const arquivo: ArquivoDiff = atual

    if (trecho && !linha.startsWith('@@')) {
      const sinal = linha.charAt(0)
      if (sinal === '+' || sinal === '-' || sinal === ' ') {
        const tipo: TipoLinhaDiff = sinal === '+' ? 'entrou' : sinal === '-' ? 'saiu' : 'contexto'
        if (tipo === 'entrou') arquivo.entrou++
        if (tipo === 'saiu') arquivo.saiu++
        if (mostradas < MAX_LINHAS_POR_ARQUIVO) {
          trecho.linhas.push({
            tipo,
            texto: linha.slice(1),
            antes: tipo === 'entrou' ? null : linhaAntes,
            depois: tipo === 'saiu' ? null : linhaDepois
          })
          mostradas++
        } else {
          arquivo.cortado = true
        }
        if (tipo !== 'entrou') linhaAntes++
        if (tipo !== 'saiu') linhaDepois++
        continue
      }
      // "\ No newline at end of file" e linhas vazias do fim não contam.
      if (sinal === '\\' || linha === '') continue
      trecho = null
    }

    const cab = CABECALHO_TRECHO.exec(linha)
    if (cab) {
      linhaAntes = Number(cab[1])
      linhaDepois = Number(cab[3])
      trecho = { cabecalho: linha, linhas: [] }
      if (mostradas < MAX_LINHAS_POR_ARQUIVO) arquivo.trechos.push(trecho)
      continue
    }
    if (linha.startsWith('--- ')) deMenos = semPrefixo(linha.slice(4))
    else if (linha.startsWith('+++ ')) deMais = semPrefixo(linha.slice(4))
    else if (linha.startsWith('new file mode')) arquivo.estado = 'criado'
    else if (linha.startsWith('deleted file mode')) arquivo.estado = 'apagado'
    else if (linha.startsWith('rename from ')) {
      arquivo.caminhoAntes = desfazerAspas(linha.slice('rename from '.length))
      arquivo.estado = 'renomeado'
    } else if (linha.startsWith('rename to ')) arquivo.caminho = desfazerAspas(linha.slice('rename to '.length))
    else if (linha.startsWith('Binary files ')) {
      arquivo.binario = true
      const m = /^Binary files (.+) and (.+) differ$/.exec(linha)
      if (m) {
        const a = semPrefixo(m[1])
        const b = semPrefixo(m[2])
        if (!arquivo.caminho) arquivo.caminho = b ?? a ?? ''
        if (a === null) arquivo.estado = 'criado'
        if (b === null) arquivo.estado = 'apagado'
      }
    }
  }
  fechar()
  return arquivos
}

/** Linhas lado a lado: o que saiu à esquerda, o que entrou à direita, emparelhados por bloco. */
export interface ParLadoALado {
  esquerda: LinhaDiff | null
  direita: LinhaDiff | null
}

export function ladoALado(trecho: TrechoDiff): ParLadoALado[] {
  const pares: ParLadoALado[] = []
  let saiu: LinhaDiff[] = []
  let entrou: LinhaDiff[] = []
  const despejar = (): void => {
    const n = Math.max(saiu.length, entrou.length)
    for (let i = 0; i < n; i++) pares.push({ esquerda: saiu[i] ?? null, direita: entrou[i] ?? null })
    saiu = []
    entrou = []
  }
  for (const linha of trecho.linhas) {
    if (linha.tipo === 'saiu') saiu.push(linha)
    else if (linha.tipo === 'entrou') entrou.push(linha)
    else {
      despejar()
      pares.push({ esquerda: linha, direita: linha })
    }
  }
  despejar()
  return pares
}
