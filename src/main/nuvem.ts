import { createHash, randomBytes } from 'node:crypto'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'

/** Fala HTTP com o Supabase. Sem Electron aqui, para os testes usarem um servidor falso. */

export interface Servidor {
  url: string
  chave: string
}

export interface Tokens {
  acesso: string
  renovacao: string
  venceEm: number
}

/** Mensagem pronta para a tela. */
export class ErroNuvem extends Error {
  /** O servidor recusou o login (vencido, revogado, conta apagada), não uma falha de rede. */
  readonly recusado: boolean
  constructor(mensagem: string, recusado = false) {
    super(mensagem)
    this.recusado = recusado
  }
}

const PRAZO_MS = 15_000

async function pedir(servidor: Servidor, caminho: string, corpo: unknown, acesso?: string): Promise<unknown> {
  let resposta: Response
  try {
    resposta = await fetch(`${servidor.url}${caminho}`, {
      method: 'POST',
      headers: {
        apikey: servidor.chave,
        'Content-Type': 'application/json',
        ...(acesso ? { Authorization: `Bearer ${acesso}` } : {})
      },
      body: JSON.stringify(corpo),
      signal: AbortSignal.timeout(PRAZO_MS)
    })
  } catch {
    throw new ErroNuvem('Não consegui falar com o servidor da Bigorna. Confira sua internet.')
  }
  const texto = await resposta.text().catch(() => '')
  let dados: unknown = null
  try {
    dados = texto ? JSON.parse(texto) : null
  } catch {
    // Página de erro de proxy, por exemplo: vale só o status.
  }
  if (resposta.ok) return dados
  // P0001 é o raise exception das nossas funções: já vem em português.
  const erro = dados as { code?: unknown; message?: unknown } | null
  if (erro?.code === 'P0001' && typeof erro.message === 'string') throw new ErroNuvem(erro.message)
  const recusado = [400, 401, 403].includes(resposta.status)
  throw new ErroNuvem(`O servidor da Bigorna respondeu com erro (${resposta.status}). Tente de novo daqui a pouco.`, recusado)
}

function lerTokens(dados: unknown): Tokens {
  const d = (dados ?? {}) as Record<string, unknown>
  if (typeof d.access_token !== 'string' || typeof d.refresh_token !== 'string') {
    throw new ErroNuvem('O servidor da Bigorna não devolveu o login')
  }
  const segundos = typeof d.expires_in === 'number' ? d.expires_in : 3600
  return { acesso: d.access_token, renovacao: d.refresh_token, venceEm: Date.now() + segundos * 1000 }
}

export async function renovarTokens(servidor: Servidor, renovacao: string): Promise<Tokens> {
  return lerTokens(await pedir(servidor, '/auth/v1/token?grant_type=refresh_token', { refresh_token: renovacao }))
}

export async function encerrarSessao(servidor: Servidor, acesso: string): Promise<void> {
  await pedir(servidor, '/auth/v1/logout?scope=local', {}, acesso)
}

export function chamar(servidor: Servidor, funcao: string, corpo: object, acesso: string): Promise<unknown> {
  return pedir(servidor, `/rest/v1/rpc/${funcao}`, corpo, acesso)
}

/* ───────────── login pelo navegador ───────────── */

const PRAZO_LOGIN_MS = 5 * 60_000

const pagina = (titulo: string, texto: string): string =>
  `<!doctype html><html lang="pt-BR"><meta charset="utf-8"><title>Bigorna</title>` +
  `<body style="margin:0;min-height:100vh;display:grid;place-content:center;text-align:center;background:#0d0b09;color:#f4ece2;font-family:system-ui,sans-serif">` +
  `<h1>${titulo}</h1><p>${texto}</p></body></html>`

/**
 * OAuth com PKCE: o GitHub abre no navegador do sistema e a volta cai num
 * servidor que só existe durante o login, em 127.0.0.1 e numa porta sorteada.
 * O código que volta não serve sem o verificador, que nunca sai deste processo.
 */
export async function entrarPeloNavegador(
  servidor: Servidor,
  abrir: (url: string) => Promise<void>,
  sinal: AbortSignal
): Promise<Tokens> {
  const verificador = randomBytes(48).toString('base64url')
  const desafio = createHash('sha256').update(verificador).digest('base64url')
  let local: Server | null = null
  let prazo: NodeJS.Timeout | undefined
  let aoCancelar = (): void => undefined
  try {
    const codigo = await new Promise<string>((resolver, rejeitar) => {
      aoCancelar = () => rejeitar(new ErroNuvem('Login cancelado'))
      if (sinal.aborted) return aoCancelar()
      sinal.addEventListener('abort', aoCancelar)
      prazo = setTimeout(() => rejeitar(new ErroNuvem('O login demorou demais. Tente de novo.')), PRAZO_LOGIN_MS)
      local = createServer((req, res) => {
        const url = new URL(req.url ?? '/', 'http://127.0.0.1')
        const recebido = url.searchParams.get('code')
        const falhou = url.searchParams.has('error')
        if (req.method !== 'GET' || url.pathname !== '/conta' || (!recebido && !falhou)) {
          res.writeHead(404).end()
          return
        }
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', Connection: 'close' })
        res.end(
          recebido
            ? pagina('Pronto!', 'Pode fechar esta aba e voltar para a Bigorna.')
            : pagina('O login não foi concluído', 'Volte para a Bigorna e tente de novo.')
        )
        if (recebido) resolver(recebido)
        else rejeitar(new ErroNuvem('O GitHub não concluiu o login. Tente de novo.'))
      })
      local.on('error', () => rejeitar(new ErroNuvem('Não consegui preparar o login nesta máquina')))
      local.listen(0, '127.0.0.1', () => {
        const { port } = local?.address() as AddressInfo
        const url = new URL(`${servidor.url}/auth/v1/authorize`)
        url.searchParams.set('provider', 'github')
        url.searchParams.set('redirect_to', `http://127.0.0.1:${port}/conta`)
        url.searchParams.set('code_challenge', desafio)
        url.searchParams.set('code_challenge_method', 's256')
        abrir(url.href).catch(() => rejeitar(new ErroNuvem('Não consegui abrir o navegador')))
      })
    })
    return lerTokens(await pedir(servidor, '/auth/v1/token?grant_type=pkce', { auth_code: codigo, code_verifier: verificador }))
  } finally {
    clearTimeout(prazo)
    sinal.removeEventListener('abort', aoCancelar)
    ;(local as Server | null)?.close()
  }
}
