import { randomBytes, timingSafeEqual } from 'node:crypto'
import { mkdirSync, writeFileSync } from 'node:fs'
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http'
import type { AddressInfo } from 'node:net'
import { join } from 'node:path'
import { app } from 'electron'
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js'
import { z } from 'zod'
import { COLUNAS, LIMITES_CARD, type CardDetalhe } from '../shared/api'
import { receberHook } from './ia'
import {
  ErroKanban,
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
 *  - /hooks: receptor dos hooks do Claude Code, que viram status no card.
 * Ouve só em 127.0.0.1 e exige um token gerado a cada início do app.
 */

const HOST = '127.0.0.1'
const CAMINHO_MCP = '/mcp'
const CAMINHO_HOOKS = '/hooks'
/** Pedidos MCP e cargas de hook são JSON pequenos; nada aqui precisa passar disso. */
const LIMITE_CORPO = 1024 * 1024

export interface ConexaoLocal {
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

function criarServidorMcp(): McpServer {
  const mcp = new McpServer(
    { name: 'bigorna', version: app.getVersion() },
    {
      instructions:
        'Kanban da Bigorna, o app onde o dev organiza a sprint. Leia o card antes de trabalhar nele, ' +
        'registre o progresso em marcos importantes e mova para "Em revisão" quando terminar. ' +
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
      description: 'Move o card para outra coluna. A IA pode usar "A fazer", "Em progresso" e "Em revisão"; "Feito" é só do dev.',
      inputSchema: { id: esquemaId, coluna: z.enum(COLUNAS) },
      annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false }
    },
    ({ id, coluna }) =>
      executar(() => {
        if (coluna === 'Feito') {
          throw new ErroKanban('Só o dev move cards para "Feito". Mova para "Em revisão" e avise que terminou.')
        }
        moverCard(idCard(id), coluna, Number.MAX_SAFE_INTEGER, 'ia')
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
      description: 'Cria um card novo em "A fazer". Use quando o dev pedir ou quando achar trabalho que merece card próprio.',
      inputSchema: {
        titulo: z.string().min(1),
        descricao: z.string().optional(),
        criterios: z.string().optional().describe('Critérios de aceite, um por linha'),
        stack: z.array(z.string()).optional(),
        tamanho: z.enum(['P', 'M', 'G']).optional()
      },
      annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false }
    },
    (entrada) =>
      executar(() => {
        const card = criarCard({ ...entrada, coluna: 'A fazer' }, 'ia')
        return `Card ${card.id} criado em "A fazer".`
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

async function atender(req: IncomingMessage, res: ServerResponse, porta: number, token: string): Promise<void> {
  // Host fixo barra DNS rebinding: um site que aponte um domínio para 127.0.0.1
  // chega aqui com o Host dele, não com o nosso.
  const hostsAceitos = [`${HOST}:${porta}`, `localhost:${porta}`]
  if (!hostsAceitos.includes(req.headers.host ?? '')) return responder(res, 403, 'Host recusado')

  // O Claude Code não manda Origin; navegador sempre manda. Página web não entra.
  if (req.headers.origin !== undefined) return responder(res, 403, 'Origem recusada')

  if (!tokenConfere(req.headers.authorization, token)) return responder(res, 401, 'Token inválido')

  const url = new URL(req.url ?? '/', `http://${HOST}`)
  if (url.pathname !== CAMINHO_MCP && url.pathname !== CAMINHO_HOOKS) return responder(res, 404, 'Não encontrado')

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

  if (url.pathname === CAMINHO_HOOKS) {
    const terminal = Number(req.headers['x-bigorna-terminal'])
    if (Number.isInteger(terminal)) receberHook(terminal, corpo)
    // Resposta vazia: a Bigorna só observa, nunca decide pelo dev.
    res.writeHead(200, { 'Content-Type': 'application/json' }).end('{}')
    return
  }

  const mcp = criarServidorMcp()
  const transporte = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined })
  res.on('close', () => {
    void transporte.close()
    void mcp.close()
  })
  await mcp.connect(transporte)
  await transporte.handleRequest(req, res, corpo)
}

/* ───────────── arquivos para o Claude Code ───────────── */

const EVENTOS_DE_HOOK = [
  'SessionStart',
  'UserPromptSubmit',
  'PreToolUse',
  'PostToolUse',
  'Notification',
  'Stop',
  'SessionEnd'
] as const

/**
 * Configs que o Claude Code lê. O token entra por variável de ambiente do
 * terminal, expandida pelo próprio Claude Code, para nunca ir parar em disco.
 * A URL dos hooks vai literal porque o Claude Code não expande variável nela;
 * a porta não é segredo.
 */
function gravarConfigs(urlHooks: string): { arquivoMcp: string; arquivoSettings: string } {
  const pasta = join(app.getPath('userData'), 'claude')
  mkdirSync(pasta, { recursive: true })

  const arquivoMcp = join(pasta, 'bigorna.mcp.json')
  const mcp = {
    mcpServers: {
      bigorna: {
        type: 'http',
        url: '${BIGORNA_MCP_URL}',
        headers: { Authorization: 'Bearer ${BIGORNA_MCP_TOKEN}' }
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
      allow: ['mcp__bigorna__listar_cards', 'mcp__bigorna__ler_card', 'mcp__bigorna__contexto_do_card']
    },
    hooks: Object.fromEntries(EVENTOS_DE_HOOK.map((evento) => [evento, [gancho]]))
  }
  writeFileSync(arquivoSettings, JSON.stringify(settings, null, 2) + '\n', 'utf8')

  return { arquivoMcp, arquivoSettings }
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
