import { test, before, after, beforeEach, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { abrirBanco, fecharBanco } from '../src/main/banco.ts'
import { criarConta, marcarBoasVindas, type Conta } from '../src/main/conta.ts'
import { criarCard, listarCards, moverCard } from '../src/main/kanban.ts'

/** Supabase de mentira: confere PKCE e só aceita cada refresh token uma vez. */
let servidor: Server
let url = ''
let pedidos: { caminho: string; corpo: Record<string, unknown>; autorizacao?: string }[] = []
let desafio = ''
let geracao = 0
let validade = 3600
let caiu = false
let perfil = { nome: 'dev-github', visivel: false }

before(async () => {
  abrirBanco(':memory:')
  servidor = createServer((req, res) => {
    let bruto = ''
    req.on('data', (parte) => (bruto += parte))
    req.on('end', () => {
      const corpo = JSON.parse(bruto || '{}') as Record<string, unknown>
      const caminho = (req.url ?? '').replace('/rest/v1/rpc/', '')
      pedidos.push({ caminho, corpo, autorizacao: req.headers.authorization })
      const responder = (status: number, dados: unknown): void => void res.writeHead(status).end(JSON.stringify(dados))
      if (caiu) return responder(503, {})
      const tokens = (): void => {
        geracao += 1
        responder(200, { access_token: `a${geracao}`, refresh_token: `r${geracao}`, expires_in: validade })
      }
      if (caminho.includes('grant_type=pkce')) {
        const certo = createHash('sha256').update(String(corpo.code_verifier)).digest('base64url') === desafio
        return certo && corpo.auth_code === 'codigo' ? tokens() : responder(400, {})
      }
      if (caminho.includes('grant_type=refresh_token')) return corpo.refresh_token === `r${geracao}` ? tokens() : responder(400, {})
      if (req.headers.authorization !== `Bearer a${geracao}`) return responder(401, {})
      if (caminho === 'minha_conta') return responder(200, [perfil])
      if (caminho === 'salvar_perfil') perfil = { nome: String(corpo.p_nome), visivel: corpo.p_visivel === true }
      if (caminho === 'ranking') return responder(200, [])
      return void res.writeHead(204).end()
    })
  })
  await new Promise<void>((pronto) => servidor.listen(0, '127.0.0.1', pronto))
  url = `http://127.0.0.1:${(servidor.address() as AddressInfo).port}`
})
after(() => {
  servidor.close()
  fecharBanco()
})

let guardado: string | null = null
let conta: Conta
const nova = (abrirNavegador: (url: string) => Promise<void> = navegador): Conta =>
  criarConta({
    servidor: { url, chave: 'publica' },
    cofre: {
      ler: async () => guardado,
      gravar: async (t) => void (guardado = t),
      apagar: async () => void (guardado = null)
    },
    abrirNavegador
  })

/** O navegador da pessoa: passa pelo GitHub e volta com o código. */
async function navegador(endereco: string): Promise<void> {
  const autorizar = new URL(endereco)
  desafio = autorizar.searchParams.get('code_challenge') ?? ''
  assert.equal(autorizar.searchParams.get('provider'), 'github')
  const volta = autorizar.searchParams.get('redirect_to') ?? ''
  assert.match(volta, /^http:\/\/127\.0\.0\.1:\d+\/conta$/)
  assert.equal((await fetch(volta.replace('/conta', '/outra'))).status, 404)
  assert.equal((await fetch(`${volta}?code=codigo`)).status, 200)
}

const chamadas = (caminho: string): number => pedidos.filter((p) => p.caminho.includes(caminho)).length

beforeEach(() => {
  pedidos = []
  guardado = null
  validade = 3600
  caiu = false
  perfil = { nome: 'dev-github', visivel: false }
  conta = nova()
})
afterEach(() => conta.parar())

test('entrar não publica nada até a pessoa escolher aparecer, e o progresso local não muda', async () => {
  const card = criarCard({ titulo: 'antigo', tamanho: 'G' }, 'voce')
  moverCard(card.id, 'Feito', 0, 'voce')
  const antes = listarCards()

  await conta.entrar()
  assert.equal(conta.estado().fase, 'dentro')
  assert.equal(conta.estado().nome, 'dev-github')
  assert.equal(chamadas('publicar_xp'), 0)

  await conta.salvarPerfil('  Ferreira  ', true)
  assert.equal(conta.estado().nome, 'Ferreira')
  assert.deepEqual(pedidos.find((p) => p.caminho === 'publicar_xp')?.corpo, { p_xp: 60, p_cards: 1 })
  assert.deepEqual(listarCards(), antes)

  // Mesmo XP não publica de novo.
  await conta.ranking()
  assert.equal(chamadas('publicar_xp'), 1)

  await conta.sair()
  assert.equal(conta.estado().fase, 'fora')
  assert.equal(guardado, null)
  assert.deepEqual(listarCards(), antes)
})

test('renovações ao mesmo tempo viram uma só, porque o refresh token vale uma vez', async () => {
  validade = 1
  await conta.entrar()
  pedidos = []
  await Promise.all([conta.ranking(), conta.ranking(), conta.ranking()])
  assert.equal(conta.estado().fase, 'dentro')
  assert.equal(guardado, `r${geracao}`)
})

test('reabrir retoma o login; servidor fora do ar não desloga, login recusado sim', async () => {
  await conta.entrar()
  const outra = nova()
  await outra.iniciar()
  assert.equal(outra.estado().nome, 'dev-github')

  caiu = true
  const semRede = nova()
  await semRede.iniciar()
  assert.equal(semRede.estado().fase, 'dentro')
  assert.ok(semRede.estado().erro)
  assert.ok(guardado)

  caiu = false
  guardado = 'r-velho'
  const vencida = nova()
  await vencida.iniciar()
  assert.equal(vencida.estado().fase, 'fora')
  assert.match(vencida.estado().erro ?? '', /venceu/)
  assert.equal(guardado, null)
})

test('cancelar o login volta ao começo sem erro', async () => {
  const parada = nova(async () => undefined)
  const login = parada.entrar()
  assert.equal(parada.estado().fase, 'entrando')
  parada.cancelar()
  await login
  assert.equal(parada.estado().fase, 'fora')
  assert.equal(parada.estado().erro, null)
})

test('nome inválido é recusado antes de sair da máquina', async () => {
  await conta.entrar()
  await assert.rejects(conta.salvarPerfil('a', true), /2 a 30/)
  await assert.rejects(conta.salvarPerfil('x'.repeat(31), true), /2 a 30/)
  assert.equal(chamadas('salvar_perfil'), 0)
})

test('boas-vindas só para banco novo, e só até responder', () => {
  assert.equal(conta.estado().boasVindas, false)
  marcarBoasVindas()
  assert.equal(conta.estado().boasVindas, true)
  conta.concluirBoasVindas()
  assert.equal(conta.estado().boasVindas, false)
})
