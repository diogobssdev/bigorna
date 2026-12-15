import type { DeteccaoProjeto } from '../../shared/api'

/**
 * Avaliação do CLAUDE.md em critérios simples e explicáveis, seguindo a
 * documentação do Claude Code: curto, concreto, com comandos que existem.
 * Nada aqui chama IA: é só leitura do texto.
 */

export interface Criterio {
  id: string
  nome: string
  ok: boolean
  peso: number
  dica: string
}

export interface Analise {
  nota: number
  linhas: number
  tokens: number
  criterios: Criterio[]
  avisos: string[]
}

/** Frases que soam boas mas não dizem à IA o que fazer. */
const VAGAS: [RegExp, string][] = [
  [/teste (suas|as) mudan[çc]as/i, '"teste suas mudanças": diga o comando, como "rode npm test antes de commitar"'],
  [/c[óo]digo limpo/i, '"código limpo": diga a regra concreta (nomes, tamanho de função, padrão)'],
  [/boas pr[áa]ticas/i, '"boas práticas": quais? Escreva a prática em uma linha'],
  [/seja cuidadoso|tenha cuidado/i, '"tenha cuidado": diga o que não fazer, e use permissões para bloquear de verdade'],
  [/write clean code|best practices/i, 'instrução genérica em inglês: troque por uma regra concreta do projeto']
]

const SECOES: { id: string; nome: string; padrao: RegExp; dica: string; peso: number }[] = [
  { id: 'comandos', nome: 'Comandos', padrao: /^#+.*(comando|command|scripts?)/im, dica: 'Liste build, teste e lint com o comando exato.', peso: 20 },
  { id: 'estrutura', nome: 'Estrutura', padrao: /^#+.*(estrutura|pastas|arquitetura|structure)/im, dica: 'Diga onde fica cada parte do código.', peso: 10 },
  { id: 'convencoes', nome: 'Convenções', padrao: /^#+.*(conven|estilo|padr|style)/im, dica: 'Regras de código que a IA erraria sem saber.', peso: 15 },
  { id: 'limites', nome: 'Sempre e Nunca', padrao: /^#+.*(nunca|sempre|n[ãa]o fa[çc]a|never|always)/im, dica: 'O que a IA deve sempre fazer e nunca fazer aqui.', peso: 15 }
]

export function analisar(texto: string, deteccao: DeteccaoProjeto | null): Analise {
  const linhas = texto ? texto.split('\n').length : 0
  // Estimativa grosseira e honesta: cerca de 4 caracteres por token.
  const tokens = Math.round(texto.length / 4)
  const avisos: string[] = []

  const criterios: Criterio[] = SECOES.map((s) => ({
    id: s.id,
    nome: s.nome,
    ok: s.padrao.test(texto),
    peso: s.peso,
    dica: s.dica
  }))

  const temTeste = /\b(test|teste)\b/i.test(texto) && /`[^`]*test[^`]*`|^\s*(npm|pnpm|yarn|gradle|\.\\gradlew|mvn|cargo|go|pytest)\b.*test/im.test(texto)
  criterios.push({
    id: 'teste',
    nome: 'Como testar',
    ok: temTeste,
    peso: 15,
    dica: 'Diga o comando de teste, por exemplo `npm test`.'
  })

  const tamanhoOk = linhas > 0 && linhas <= 200
  criterios.push({
    id: 'tamanho',
    nome: 'Até 200 linhas',
    ok: tamanhoOk,
    peso: 15,
    dica: linhas > 200 ? 'Mova trechos para .claude/rules com o campo paths.' : 'Escreva o arquivo: vazio não ajuda a IA.'
  })

  const vagas = VAGAS.filter(([padrao]) => padrao.test(texto))
  for (const [, aviso] of vagas) avisos.push(aviso)
  criterios.push({
    id: 'concreto',
    nome: 'Instruções concretas',
    ok: texto.length > 0 && vagas.length === 0,
    peso: 10,
    dica: 'Troque frases genéricas por regras que dá para verificar.'
  })

  // Comandos citados que não existem no package.json viram aviso.
  if (deteccao) {
    const citados = [...texto.matchAll(/\b(?:npm run|pnpm|yarn) ([a-z0-9:_-]+)/gi)].map((m) => m[0].toLowerCase())
    const conhecidos = new Set(deteccao.comandos.map((c) => c.toLowerCase()))
    const scriptsNode = deteccao.comandos.some((c) => /^(npm|pnpm|yarn) /.test(c))
    if (scriptsNode) {
      for (const citado of new Set(citados)) {
        const nome = citado.split(' ').at(-1) ?? ''
        if (['install', 'test', 'start', 'add', 'dlx', 'exec'].includes(nome)) continue
        const existe = [...conhecidos].some((c) => c.endsWith(` ${nome}`))
        if (!existe) avisos.push(`"${citado}" não existe nos scripts do package.json`)
      }
    }
  }

  if (/@[\w./-]+\.(md|txt)\b/.test(texto)) {
    avisos.push('Imports com @ entram inteiros no contexto: não economizam tokens.')
  }

  const total = criterios.reduce((soma, c) => soma + c.peso, 0)
  const feitos = criterios.filter((c) => c.ok).reduce((soma, c) => soma + c.peso, 0)
  return { nota: Math.round((feitos / total) * 100), linhas, tokens, criterios, avisos }
}

/* ───────────── diff por linha ───────────── */

export interface LinhaDiff {
  tipo: 'igual' | 'mais' | 'menos'
  texto: string
}

/** Diff por LCS. Para arquivos de contexto (até poucas centenas de linhas) é instantâneo. */
export function diffLinhas(antes: string, depois: string): LinhaDiff[] {
  const a = antes ? antes.split('\n') : []
  const b = depois ? depois.split('\n') : []
  if (a.length * b.length > 4_000_000) {
    return [...a.map((t): LinhaDiff => ({ tipo: 'menos', texto: t })), ...b.map((t): LinhaDiff => ({ tipo: 'mais', texto: t }))]
  }
  const tabela: number[][] = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0))
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      tabela[i][j] = a[i] === b[j] ? tabela[i + 1][j + 1] + 1 : Math.max(tabela[i + 1][j], tabela[i][j + 1])
    }
  }
  const saida: LinhaDiff[] = []
  let i = 0
  let j = 0
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      saida.push({ tipo: 'igual', texto: a[i] })
      i++
      j++
    } else if (tabela[i + 1][j] >= tabela[i][j + 1]) {
      saida.push({ tipo: 'menos', texto: a[i++] })
    } else {
      saida.push({ tipo: 'mais', texto: b[j++] })
    }
  }
  while (i < a.length) saida.push({ tipo: 'menos', texto: a[i++] })
  while (j < b.length) saida.push({ tipo: 'mais', texto: b[j++] })
  return saida
}

/** Esconde trechos iguais longos, deixando 2 linhas de contexto em volta das mudanças. */
export function resumirDiff(linhas: LinhaDiff[]): (LinhaDiff | { tipo: 'pulo'; quantas: number })[] {
  const perto = new Set<number>()
  linhas.forEach((l, i) => {
    if (l.tipo !== 'igual') for (let k = i - 2; k <= i + 2; k++) perto.add(k)
  })
  const saida: (LinhaDiff | { tipo: 'pulo'; quantas: number })[] = []
  let pulando = 0
  linhas.forEach((l, i) => {
    if (perto.has(i)) {
      if (pulando) saida.push({ tipo: 'pulo', quantas: pulando })
      pulando = 0
      saida.push(l)
    } else {
      pulando++
    }
  })
  if (pulando) saida.push({ tipo: 'pulo', quantas: pulando })
  return saida
}

/* ───────────── blocos prontos ───────────── */

export function blocosSugeridos(deteccao: DeteccaoProjeto | null): { nome: string; texto: string }[] {
  const comandos = deteccao?.comandos.length
    ? deteccao.comandos.map((c) => `${c}`).join('\n')
    : 'npm install\nnpm run build\nnpm test'
  return [
    {
      nome: 'Visão do projeto',
      texto: '# Nome do projeto\n\nO que é, para quem e em que fase está, em duas ou três frases.\n'
    },
    {
      nome: 'Stack',
      texto: `## Stack\n\n${(deteccao?.stack.length ? deteccao.stack : ['Linguagem', 'Framework']).map((s) => `- ${s}`).join('\n')}\n`
    },
    { nome: 'Comandos', texto: `## Comandos\n\n\`\`\`bash\n${comandos}\n\`\`\`\n` },
    { nome: 'Estrutura', texto: '## Estrutura\n\n- `src/`: código da aplicação\n- `tests/`: testes\n' },
    {
      nome: 'Convenções',
      texto: '## Convenções de código\n\n- Regra concreta que a IA erraria sem saber (ex.: "componentes em PascalCase, um por arquivo").\n'
    },
    { nome: 'Fluxo de Git', texto: '## Git\n\n- Branches: `feat/...`, `fix/...`.\n- Commits no estilo Conventional Commits.\n' },
    { nome: 'Sempre', texto: '## Sempre\n\n- Rodar o build antes de commitar.\n' },
    { nome: 'Nunca', texto: '## Nunca\n\n- Commitar `.env`, tokens ou credenciais.\n' }
  ]
}

/* ───────────── agentes ───────────── */

export interface Agente {
  nome: string
  descricao: string
  ferramentas: string[]
  modelo: 'inherit' | 'sonnet' | 'opus' | 'haiku'
  instrucoes: string
}

export const FERRAMENTAS_AGENTE = [
  { id: 'Read', nome: 'Ler arquivos' },
  { id: 'Grep', nome: 'Buscar no código' },
  { id: 'Glob', nome: 'Listar arquivos' },
  { id: 'Edit', nome: 'Editar arquivos' },
  { id: 'Write', nome: 'Criar arquivos' },
  { id: 'Bash', nome: 'Rodar comandos' },
  { id: 'WebFetch', nome: 'Ler páginas da web' }
] as const

/**
 * Agentes prontos para começar. O revisor mentor só lê e roda git para ver o
 * diff: não edita nada, e o Claude Code ainda pede permissão para cada comando.
 */
export const AGENTES_PRONTOS: { rotulo: string; agente: Agente }[] = [
  {
    rotulo: 'Revisor mentor',
    agente: {
      nome: 'revisor-mentor',
      descricao:
        'Revisa o diff da branch antes do PR e explica o porquê de cada sugestão, com o conceito por trás e o que estudar. Use quando terminar uma tarefa e antes de abrir o PR.',
      ferramentas: ['Read', 'Grep', 'Glob', 'Bash'],
      modelo: 'inherit',
      instrucoes: [
        'Você é um dev sênior revisando o trabalho de um dev júnior que quer chegar a pleno. Seu papel é ensinar, não só apontar.',
        '',
        '## Como revisar',
        '',
        '1. Veja o que mudou com `git diff main...HEAD` (ou contra a branch base que o dev disser) e `git status`. Não edite arquivo nenhum.',
        '2. Leia os arquivos mexidos inteiros quando precisar do contexto, e o CLAUDE.md do projeto para as regras do time.',
        '3. Rode os testes ou o build só se o dev pedir.',
        '',
        '## Como responder',
        '',
        'Comece com o que ficou bom, em uma ou duas frases concretas.',
        '',
        'Depois, uma sugestão por item, da mais importante para a menos:',
        '',
        '- **Onde**: arquivo e linha.',
        '- **O quê**: a mudança sugerida, curta.',
        '- **Por quê**: o conceito por trás (por exemplo, coesão, efeito colateral, condição de corrida, injeção) explicado em linguagem simples.',
        '- **Peso**: bloqueia o PR, vale corrigir agora ou é detalhe.',
        '- **Para estudar**: um tema ou termo para pesquisar, sem link inventado.',
        '',
        'Feche com no máximo três temas de estudo que apareceram mais de uma vez. Se não houver nada importante, diga isso: não invente problema para preencher a lista.'
      ].join('\n')
    }
  }
]

/** Gera o subagente no formato do Claude Code: frontmatter + instruções. */
export function agenteEmMarkdown(agente: Agente): string {
  const descricao = agente.descricao.replace(/\s+/g, ' ').trim()
  const linhas = ['---', `name: ${agente.nome}`, `description: ${valorYaml(descricao)}`]
  if (agente.ferramentas.length) linhas.push(`tools: ${agente.ferramentas.join(', ')}`)
  if (agente.modelo !== 'inherit') linhas.push(`model: ${agente.modelo}`)
  linhas.push('---', '', agente.instrucoes.trim(), '')
  return linhas.join('\n')
}

/** Aspas só quando o YAML precisa: dois-pontos, # ou caractere especial no início. */
function valorYaml(texto: string): string {
  if (/[:#]|^[\s'"&*!|>%@`{[\]-]/.test(texto)) return JSON.stringify(texto)
  return texto
}

function lerValorYaml(texto: string): string {
  if (texto.startsWith('"') && texto.endsWith('"')) {
    try {
      const lido: unknown = JSON.parse(texto)
      if (typeof lido === 'string') return lido
    } catch {
      // Não era JSON: devolve como está, sem as aspas.
    }
    return texto.slice(1, -1)
  }
  if (texto.startsWith("'") && texto.endsWith("'")) return texto.slice(1, -1).replace(/''/g, "'")
  return texto
}

/** Lê de volta um subagente salvo, para editar no formulário. */
export function markdownEmAgente(texto: string): Agente | null {
  const partes = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(texto)
  if (!partes) return null
  const campos = Object.fromEntries(
    partes[1]
      .split(/\r?\n/)
      .map((l) => /^(\w+):\s*(.*)$/.exec(l))
      .filter((m): m is RegExpExecArray => m !== null)
      .map((m) => [m[1], m[2].trim()])
  )
  const modelo = ['sonnet', 'opus', 'haiku'].includes(campos.model) ? (campos.model as Agente['modelo']) : 'inherit'
  return {
    nome: campos.name ?? '',
    descricao: lerValorYaml(campos.description ?? ''),
    ferramentas: (campos.tools ?? '')
      .split(',')
      .map((f: string) => f.trim())
      .filter(Boolean),
    modelo,
    instrucoes: partes[2].trim()
  }
}

/** Nome de arquivo seguro: minúsculas, números e hífen. */
export function nomeDeArquivo(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64)
}
