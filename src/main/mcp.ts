import { randomBytes, timingSafeEqual } from 'node:crypto'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http'
import type { AddressInfo } from 'node:net'
import { delimiter, join } from 'node:path'
import { app } from 'electron'
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js'
import { z } from 'zod'
import { COLUNAS, FERRAMENTAS_PRE_LIBERADAS, LIMITES_CARD, type CardDetalhe } from '../shared/api'
import { assumirCard, cardDoPedido } from './cardDaAba'
import { receberHookEvals } from './evals'
import { dadosDoTerminal, perfilDoTerminal, receberHook, receberUso } from './ia'
import { garantirBase, projetoDaAba } from './revisao'
import { gravarSquad, type ArquivosSquad } from './squad'
import {
  ErroKanban,
  comPerfil,
  comentarCard,
  criarCard,
  criarSubtarefa,
  editarCard,
  idCard,
  lerCard,
  listarCards,
  marcarSubtarefa,
  moverCard,
  projetoDoCard
} from './kanban'

/**
 * Servidor local da Bigorna, numa porta só:
 *  - /mcp: servidor MCP "bigorna", por onde o Claude Code enxerga o Kanban;
 *  - /hooks: receptor dos hooks do Claude Code, que viram status no card;
 *  - /uso: números da status line (contexto, custo estimado, limites).
 * Ouve só em 127.0.0.1 e exige um token gerado a cada início do app.
 */

const HOST = '127.0.0.1'
const CAMINHO_MCP = '/mcp'
const CAMINHO_HOOKS = '/hooks'
const CAMINHO_USO = '/uso'
/** Pedidos MCP e cargas de hook são JSON pequenos; nada aqui precisa passar disso. */
const LIMITE_CORPO = 1024 * 1024

export interface ConexaoLocal extends ArquivosSquad {
  url: string
  urlHooks: string
  token: string
  /** Para `claude --mcp-config`. Não contém segredo: o token vem do ambiente. */
  arquivoMcp: string
  /** Para `claude --settings`: os hooks. Também sem segredo. */
  arquivoSettings: string
}

let servidor: Server | null = null
let conexao: ConexaoLocal | null = null

/* ───────────── ferramentas MCP ───────────── */

type Resultado = { content: { type: 'text'; text: string }[]; isError?: boolean }

const ok = (texto: string): Resultado => ({ content: [{ type: 'text', text: texto }] })

/** Erro de regra vira resposta para a IA corrigir o pedido; erro inesperado também, sem detalhes internos. */
function executar(trabalho: () => string): Resultado {
  try {
    return ok(trabalho())
  } catch (erro) {
    const mensagem = erro instanceof ErroKanban ? erro.message : 'Erro interno da Bigorna'
    return { content: [{ type: 'text', text: mensagem }], isError: true }
  }
}

function cardEmTexto({ card, subtarefas, eventos }: CardDetalhe): string {
  const projeto = projetoDoCard(card.id)
  const linhas = [
    `# ${card.id}: ${card.titulo}`,
    '',
    `Coluna: ${card.coluna} · Tamanho: ${card.tamanho}${card.stack.length ? ` · Stack: ${card.stack.join(', ')}` : ''}`,
    projeto ? `Projeto: ${projeto.nome} (${projeto.pasta})` : 'Projeto: nenhum',
    '',
    '## Descrição',
    card.descricao || '(sem descrição)',
    '',
    '## Critérios de aceite',
    card.criterios
      ? card.criterios
          .split('\n')
          .filter(Boolean)
          .map((c) => `- ${c}`)
          .join('\n')
      : '(sem critérios)',
    '',
    '## Subtarefas',
    subtarefas.length
      ? subtarefas.map((s) => `- [${s.feita ? 'x' : ' '}] (id ${s.id}) ${s.titulo}`).join('\n')
      : '(nenhuma)'
  ]
  if (card.passagem) {
    linhas.push('', '## Passagem de contexto', card.passagem)
  }
  const conversa = eventos.filter((e) => e.tipo === 'comentario' || e.tipo === 'progresso').slice(-15)
  if (conversa.length) {
    linhas.push('', '## Comentários e progresso recentes')
    for (const e of conversa) {
      const quem = e.autor === 'ia' ? 'IA' : e.autor === 'voce' ? 'Dev' : 'Sistema'
      linhas.push(`- ${e.criadoEm.slice(0, 16).replace('T', ' ')} ${quem}: ${e.texto}`)
    }
  }
  return linhas.join('\n')
}

/** O card mais o que já foi feito nele: o bastante para uma sessão nova continuar sem perguntar. */
function contextoEmTexto(detalhe: CardDetalhe): string {
  const linhas = [cardEmTexto(detalhe)]
  if (!detalhe.card.passagem) {
    linhas.push(
      '',
      '## Passagem de contexto',
      '(vazia: ninguém registrou ainda. Ao parar de trabalhar, escreva uma com atualizar_passagem.)'
    )
  }
  const atividade = detalhe.eventos.filter((e) => e.tipo === 'comando' || e.tipo === 'arquivo' || e.tipo === 'movido')
  const arquivos = [...new Set(detalhe.eventos.filter((e) => e.tipo === 'arquivo').map((e) => e.texto))].slice(-30)
  if (arquivos.length) linhas.push('', '## Arquivos já alterados neste card', ...arquivos.map((a) => `- ${a}`))
  const recentes = atividade.filter((e) => e.tipo !== 'arquivo').slice(-15)
  if (recentes.length) {
    linhas.push('', '## Atividade recente')
    for (const e of recentes) {
      linhas.push(`- ${e.criadoEm.slice(0, 16).replace('T', ' ')} ${e.tipo === 'comando' ? `$ ${e.texto}` : e.texto}`)
    }
  }
  return linhas.join('\n')
}

const esquemaId = z.string().describe('Id do card, por exemplo CARD-12')

function criarServidorMcp(terminal: number | null): McpServer {
  const mcp = new McpServer(
    { name: 'bigorna', version: app.getVersion() },
    {
      instructions:
        'Kanban da Bigorna, o app onde o dev organiza a sprint. Leia o card antes de trabalhar nele, ' +
        'registre o progresso em marcos importantes e mova para "Em revisão" quando terminar. ' +
        'Toda tarefa tem card: o pedido numa aba sem card já abre um, e tarefa nova na mesma conversa pede criar_card com comecar. ' +
        'Ao parar de trabalhar num card, deixe a passagem de contexto em dia com atualizar_passagem. ' +
        'Só o dev move cards para "Feito".'
    }
  )

  mcp.registerTool(
    'listar_cards',
    {
      title: 'Listar cards',
      description: 'Lista os cards do Kanban (id, coluna, título, tamanho e stack). Pode filtrar por coluna.',
      inputSchema: { coluna: z.enum(COLUNAS).optional().describe('Só os cards desta coluna') },
      annotations: { readOnlyHint: true, openWorldHint: false }
    },
    ({ coluna }) =>
      executar(() => {
        const cards = listarCards(coluna)
        if (!cards.length) return coluna ? `Nenhum card em "${coluna}".` : 'O Kanban está vazio.'
        return cards
          .map((c) => `${c.id} [${c.coluna}] ${c.titulo} (${c.tamanho}${c.stack.length ? `; ${c.stack.join(', ')}` : ''})`)
          .join('\n')
      })
  )

  mcp.registerTool(
    'ler_card',
    {
      title: 'Ler card',
      description: 'Lê um card inteiro: descrição, critérios de aceite, subtarefas, projeto e comentários recentes.',
      inputSchema: { id: esquemaId },
      annotations: { readOnlyHint: true, openWorldHint: false }
    },
    ({ id }) =>
      executar(() => {
        const detalhe = lerCard(idCard(id))
        if (!detalhe) throw new ErroKanban(`Card ${id} não existe`)
        return cardEmTexto(detalhe)
      })
  )

  mcp.registerTool(
    'contexto_do_card',
    {
      title: 'Contexto do card',
      description:
        'Tudo para continuar um card de onde parou: o card, a passagem de contexto deixada pela sessão anterior, ' +
        'os arquivos já alterados e a atividade recente. Use no começo de uma sessão num card já começado.',
      inputSchema: { id: esquemaId },
      annotations: { readOnlyHint: true, openWorldHint: false }
    },
    ({ id }) =>
      executar(() => {
        const detalhe = lerCard(idCard(id))
        if (!detalhe) throw new ErroKanban(`Card ${id} não existe`)
        return contextoEmTexto(detalhe)
      })
  )

  mcp.registerTool(
    'atualizar_passagem',
    {
      title: 'Atualizar passagem de contexto',
      description:
        'Substitui a passagem de contexto do card: um resumo curto em markdown para outra sessão continuar. ' +
        'Use as seções Objetivo, Decisões, Arquivos mexidos, O que falta e Próximos passos. ' +
        'Atualize ao parar de trabalhar no card e quando o dev pedir.',
      inputSchema: {
        id: esquemaId,
        texto: z.string().min(1).max(LIMITES_CARD.passagem).describe('A passagem inteira, que substitui a anterior')
      },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false }
    },
    ({ id, texto }) =>
      executar(() => {
        editarCard(idCard(id), { passagem: texto }, 'ia')
        return 'Passagem de contexto atualizada.'
      })
  )

  mcp.registerTool(
    'mover_card',
    {
      title: 'Mover card',
      description: 'Move o card para outra coluna. "Em progresso" também liga esta aba a ele. A IA pode usar "A fazer", "Em progresso" e "Em revisão"; "Feito" é só do dev.',
      inputSchema: { id: esquemaId, coluna: z.enum(COLUNAS) },
      annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false }
    },
    ({ id, coluna }) =>
      executar(() => {
        if (coluna === 'Feito') {
          throw new ErroKanban('Só o dev move cards para "Feito". Mova para "Em revisão" e avise que terminou.')
        }
        moverCard(idCard(id), coluna, Number.MAX_SAFE_INTEGER, 'ia')
        if (coluna === 'Em progresso' && terminal !== null) assumirCard(terminal, idCard(id))
        return `${id} agora está em "${coluna}".`
      })
  )

  mcp.registerTool(
    'comentar_card',
    {
      title: 'Comentar no card',
      description: 'Escreve um comentário no card, visível para o dev na linha do tempo. Use para dúvidas e decisões.',
      inputSchema: { id: esquemaId, texto: z.string().min(1) },
      annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false }
    },
    ({ id, texto }) =>
      executar(() => {
        comentarCard(idCard(id), texto, 'ia')
        return 'Comentário registrado.'
      })
  )

  mcp.registerTool(
    'registrar_progresso',
    {
      title: 'Registrar progresso',
      description: 'Registra um marco de progresso no card (o que foi feito, o que falta). Aparece destacado para o dev.',
      inputSchema: { id: esquemaId, texto: z.string().min(1) },
      annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false }
    },
    ({ id, texto }) =>
      executar(() => {
        comentarCard(idCard(id), texto, 'ia', 'progresso')
        return 'Progresso registrado.'
      })
  )

  mcp.registerTool(
    'criar_subtarefa',
    {
      title: 'Criar subtarefa',
      description: 'Cria uma subtarefa (item de checklist) no card. Útil para quebrar o plano em passos.',
      inputSchema: { id: esquemaId, titulo: z.string().min(1) },
      annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false }
    },
    ({ id, titulo }) =>
      executar(() => {
        const subtarefa = criarSubtarefa(idCard(id), titulo, 'ia')
        return `Subtarefa criada (id ${subtarefa.id}).`
      })
  )

  mcp.registerTool(
    'concluir_subtarefa',
    {
      title: 'Concluir subtarefa',
      description: 'Marca uma subtarefa do card como feita. O id da subtarefa aparece em ler_card.',
      inputSchema: { id: esquemaId, subtarefa_id: z.number().int() },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false }
    },
    ({ id, subtarefa_id }) =>
      executar(() => {
        marcarSubtarefa(subtarefa_id, true, 'ia', idCard(id))
        return 'Subtarefa concluída.'
      })
  )

  mcp.registerTool(
    'criar_card',
    {
      title: 'Criar card',
      description:
        'Cria um card novo no projeto desta aba. Com comecar: true ele já nasce em "Em progresso" e a aba passa a trabalhar nele: ' +
        'use quando o dev pedir uma tarefa diferente da do card atual. Sem isso fica em "A fazer", para trabalho que você achou e não vai fazer agora.',
      inputSchema: {
        titulo: z.string().min(1),
        descricao: z.string().optional(),
        criterios: z.string().optional().describe('Critérios de aceite, um por linha'),
        stack: z.array(z.string()).optional(),
        tamanho: z.enum(['P', 'M', 'G']).optional(),
        comecar: z.boolean().optional().describe('true quando o trabalho começa agora')
      },
      annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false }
    },
    ({ comecar, ...entrada }) =>
      executar(() => {
        const coluna = comecar ? 'Em progresso' : 'A fazer'
        const card = criarCard({ ...entrada, coluna, projetoId: terminal === null ? null : projetoDaAba(terminal) }, 'ia')
        if (comecar && terminal !== null) assumirCard(terminal, card.id)
        return `Card ${card.id} criado em "${coluna}".`
      })
  )

  mcp.registerTool(
    'editar_card',
    {
      title: 'Editar card',
      description: 'Troca título, descrição, critérios, stack ou tamanho do card. Só muda os campos enviados.',
      inputSchema: {
        id: esquemaId,
        titulo: z.string().min(1).optional(),
        descricao: z.string().optional(),
        criterios: z.string().optional().describe('Critérios de aceite, um por linha'),
        stack: z.array(z.string()).optional(),
        tamanho: z.enum(['P', 'M', 'G']).optional()
      },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false }
    },
    ({ id, ...edicao }) =>
      executar(() => {
        editarCard(idCard(id), edicao, 'ia')
        return `${id} atualizado.`
      })
  )

  return mcp
}

/* ───────────── HTTP ───────────── */

function tokenConfere(cabecalho: string | undefined, token: string): boolean {
  const esperado = Buffer.from(`Bearer ${token}`)
  const recebido = Buffer.from(cabecalho ?? '')
  return recebido.length === esperado.length && timingSafeEqual(recebido, esperado)
}

function responder(res: ServerResponse, status: number, mensagem: string): void {
  res.writeHead(status, { 'Content-Type': 'text/plain; charset=utf-8' }).end(mensagem)
}

function lerCorpo(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    let tamanho = 0
    const partes: Buffer[] = []
    req.on('data', (parte: Buffer) => {
      tamanho += parte.length
      if (tamanho > LIMITE_CORPO) {
        reject(new Error('Corpo grande demais'))
        req.destroy()
        return
      }
      partes.push(parte)
    })
    req.on('end', () => resolve(Buffer.concat(partes).toString('utf8')))
    req.on('error', reject)
  })
}

/** Erro ao abrir o card nunca pode segurar o pedido da pessoa. */
function cardSemFalhar(terminal: number, corpo: unknown): string | null {
  try {
    return cardDoPedido(terminal, corpo)
  } catch (erro) {
    console.error('Card do pedido não aberto', erro)
    return null
  }
}

async function atender(req: IncomingMessage, res: ServerResponse, porta: number, token: string): Promise<void> {
  // Host fixo barra DNS rebinding: um site que aponte um domínio para 127.0.0.1
  // chega aqui com o Host dele, não com o nosso.
  const hostsAceitos = [`${HOST}:${porta}`, `localhost:${porta}`]
  if (!hostsAceitos.includes(req.headers.host ?? '')) return responder(res, 403, 'Host recusado')

  // O Claude Code não manda Origin; navegador sempre manda. Página web não entra.
  if (req.headers.origin !== undefined) return responder(res, 403, 'Origem recusada')

  if (!tokenConfere(req.headers.authorization, token)) return responder(res, 401, 'Token inválido')

  const url = new URL(req.url ?? '/', `http://${HOST}`)
  if (![CAMINHO_MCP, CAMINHO_HOOKS, CAMINHO_USO].includes(url.pathname)) return responder(res, 404, 'Não encontrado')

  // Sem sessão: cada POST é independente, então GET (fluxo SSE) e DELETE não se aplicam.
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST')
    return responder(res, 405, 'Método não permitido')
  }

  let corpo: unknown
  try {
    corpo = JSON.parse(await lerCorpo(req))
  } catch {
    return responder(res, 400, 'Corpo inválido')
  }

  const terminal = Number(req.headers['x-bigorna-terminal'])
  const perfil = Number.isInteger(terminal) ? perfilDoTerminal(terminal) : null

  if (url.pathname === CAMINHO_HOOKS || url.pathname === CAMINHO_USO) {
    let resposta: object = {}
    if (Number.isInteger(terminal)) {
      const evento = typeof corpo === 'object' && corpo !== null ? (corpo as Record<string, unknown>).hook_event_name : undefined
      const pedidoNovo = url.pathname === CAMINHO_HOOKS && evento === 'UserPromptSubmit'
      // Antes de tudo: histórico, checkpoint e eval deste pedido já saem com o card certo.
      const aviso = pedidoNovo ? comPerfil(perfil, () => cardSemFalhar(terminal, corpo)) : null
      if (aviso) resposta = { hookSpecificOutput: { hookEventName: 'UserPromptSubmit', additionalContext: aviso } }
      const receber = url.pathname === CAMINHO_HOOKS ? receberHook : receberUso
      comPerfil(perfil, () => receber(terminal, corpo))
      if (url.pathname === CAMINHO_HOOKS) receberHookEvals(terminal, corpo)
      // O Claude Code espera a resposta do hook antes de seguir: o checkpoint
      // do início da tarefa sai antes de a IA mexer em qualquer arquivo. O
      // teto fica abaixo do timeout do hook (5 s) para nunca travar a sessão.
      if (pedidoNovo) {
        await Promise.race([garantirBase(terminal), new Promise((ok) => setTimeout(ok, 4000))])
      }
      if (url.pathname === CAMINHO_USO) resposta = { card: dadosDoTerminal(terminal)?.cardId ?? null }
    }
    // Só informa (o card da aba): a Bigorna nunca aprova nem nega pelo dev.
    res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(resposta))
    return
  }

  const mcp = criarServidorMcp(Number.isInteger(terminal) ? terminal : null)
  const transporte = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined })
  res.on('close', () => {
    void transporte.close()
    void mcp.close()
  })
  // Tudo que as ferramentas gravarem durante este pedido leva o perfil da sessão.
  await comPerfil(perfil, async () => {
    await mcp.connect(transporte)
    await transporte.handleRequest(req, res, corpo)
  })
}

/* ───────────── arquivos para o Claude Code ───────────── */

const EVENTOS_DE_HOOK = [
  'SessionStart',
  'UserPromptSubmit',
  'PreToolUse',
  'PostToolUse',
  'PostToolUseFailure',
  'Notification',
  'Stop',
  'StopFailure',
  'SessionEnd'
] as const

/**
 * Status line das sessões da Bigorna: mostra uma linha curta e repassa ao app
 * só os números que ele usa. Roda no Node de quem usa; sem Node no PATH, a
 * Bigorna não instala a status line e o resto segue igual.
 */
const SCRIPT_STATUS_LINE = `// Gerado pela Bigorna a cada início. Não edite: será sobrescrito.
let entrada = ''
process.stdin.setEncoding('utf8')
process.stdin.on('data', (parte) => { entrada += parte })
process.stdin.on('end', async () => {
  let d = {}
  try { d = JSON.parse(entrada) } catch {}
  const pct = (v) => (typeof v === 'number' ? Math.round(v) + '%' : null)
  const partes = [d.model && d.model.display_name]
  const ctx = pct(d.context_window && d.context_window.used_percentage)
  if (ctx) partes.push('contexto ' + ctx)
  const h5 = pct(d.rate_limits && d.rate_limits.five_hour && d.rate_limits.five_hour.used_percentage)
  if (h5) partes.push('5h ' + h5)
  // O card da aba muda no meio da sessão: quem sabe o atual é o app.
  const mostrar = (card) => console.log(['Bigorna', card, ...partes].filter(Boolean).join(' · '))
  const { BIGORNA_MCP_URL: url, BIGORNA_MCP_TOKEN: token, BIGORNA_TERMINAL_ID: terminal } = process.env
  if (!url || !token || !terminal) return mostrar(process.env.BIGORNA_CARD_ID)
  let card = process.env.BIGORNA_CARD_ID
  const corpo = { session_id: d.session_id, cwd: d.cwd, model: d.model, context_window: d.context_window, cost: d.cost, rate_limits: d.rate_limits }
  try {
    const r = await fetch(url.replace(/\\/mcp$/, '/uso'), {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json', 'X-Bigorna-Terminal': terminal },
      body: JSON.stringify(corpo),
      signal: AbortSignal.timeout(1500)
    })
    if (r.ok) card = (await r.json()).card
  } catch {}
  mostrar(card)
})
`

function temNode(): boolean {
  const nomes = process.platform === 'win32' ? ['node.exe'] : ['node']
  return (process.env.PATH ?? '')
    .split(delimiter)
    .filter(Boolean)
    .some((pasta) => nomes.some((nome) => existsSync(join(pasta, nome))))
}

/**
 * Configs que o Claude Code lê. O token entra por variável de ambiente do
 * terminal, expandida pelo próprio Claude Code, para nunca ir parar em disco.
 * A URL dos hooks vai literal porque o Claude Code não expande variável nela;
 * a porta não é segredo.
 */
function gravarConfigs(urlHooks: string): ArquivosSquad & { arquivoMcp: string; arquivoSettings: string } {
  const pasta = join(app.getPath('userData'), 'claude')
  mkdirSync(pasta, { recursive: true })

  const arquivoMcp = join(pasta, 'bigorna.mcp.json')
  const mcp = {
    mcpServers: {
      bigorna: {
        type: 'http',
        url: '${BIGORNA_MCP_URL}',
        // O terminal diz de qual sessão (e perfil de conta) vem cada ação da IA no Kanban.
        headers: { Authorization: 'Bearer ${BIGORNA_MCP_TOKEN}', 'X-Bigorna-Terminal': '${BIGORNA_TERMINAL_ID}' }
      }
    }
  }
  writeFileSync(arquivoMcp, JSON.stringify(mcp, null, 2) + '\n', 'utf8')

  const gancho = {
    hooks: [
      {
        type: 'http',
        url: urlHooks,
        timeout: 5,
        headers: {
          Authorization: 'Bearer $BIGORNA_MCP_TOKEN',
          'X-Bigorna-Terminal': '$BIGORNA_TERMINAL_ID'
        },
        allowedEnvVars: ['BIGORNA_MCP_TOKEN', 'BIGORNA_TERMINAL_ID']
      }
    ]
  }
  const arquivoSettings = join(pasta, 'bigorna.settings.json')
  const settings = {
    // Só leitura do Kanban dispensa pergunta; tudo que escreve continua pedindo.
    permissions: {
      allow: FERRAMENTAS_PRE_LIBERADAS.map((nome) => `mcp__bigorna__${nome}`)
    },
    hooks: Object.fromEntries(EVENTOS_DE_HOOK.map((evento) => [evento, [gancho]])),
    ...statusLine(pasta)
  }
  writeFileSync(arquivoSettings, JSON.stringify(settings, null, 2) + '\n', 'utf8')

  return { arquivoMcp, arquivoSettings, ...gravarSquad(pasta, app.getVersion()) }
}

function statusLine(pasta: string): { statusLine?: { type: 'command'; command: string } } {
  if (!temNode()) return {}
  const script = join(pasta, 'bigorna-statusline.mjs')
  writeFileSync(script, SCRIPT_STATUS_LINE, 'utf8')
  // Barra normal: no Windows o comando pode rodar no Git Bash, que come a invertida.
  return { statusLine: { type: 'command', command: `node "${script.replaceAll('\\', '/')}"` } }
}

export async function iniciarServidorLocal(): Promise<ConexaoLocal> {
  if (conexao) return conexao

  const token = randomBytes(32).toString('base64url')
  const http = createServer((req, res) => {
    const porta = (http.address() as AddressInfo).port
    atender(req, res, porta, token).catch(() => {
      if (!res.headersSent) responder(res, 500, 'Erro interno')
      else res.end()
    })
  })

  await new Promise<void>((resolve, reject) => {
    http.once('error', reject)
    // Porta 0: o sistema escolhe uma livre a cada início.
    http.listen(0, HOST, () => resolve())
  })

  const { port } = http.address() as AddressInfo
  servidor = http
  const base = `http://${HOST}:${port}`
  conexao = {
    url: `${base}${CAMINHO_MCP}`,
    urlHooks: `${base}${CAMINHO_HOOKS}`,
    token,
    ...gravarConfigs(`${base}${CAMINHO_HOOKS}`)
  }

  // Só em desenvolvimento e só se pedido: facilita testar o servidor com curl.
  if (!app.isPackaged && process.env.BIGORNA_DEBUG_MCP === '1') {
    console.log(`[bigorna] servidor local ${conexao.url} token ${token}`)
  }
  return conexao
}

export function conexaoLocal(): ConexaoLocal | null {
  return conexao
}

export function pararServidorLocal(): void {
  servidor?.close()
  servidor = null
  conexao = null
}
