import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { abrirBanco, fecharBanco } from '../src/main/banco.ts'
import { assumirCard, cardDoPedido, ehContinuacao, pedidoVemDeBot, tituloDoPedido } from '../src/main/cardDaAba.ts'
import { dadosDoTerminal, receberHook, registrarTerminalIa } from '../src/main/ia.ts'
import { adicionarProjeto, criarCard, lerCard, listarCards, moverCard } from '../src/main/kanban.ts'
import { registrarTarefaDaAba } from '../src/main/revisao.ts'

const pastas: string[] = []
const novaPasta = (): string => {
  const p = mkdtempSync(join(tmpdir(), 'bigorna-card-'))
  pastas.push(p)
  return p
}
before(() => abrirBanco(':memory:'))
after(() => {
  fecharBanco()
  for (const p of pastas) rmSync(p, { recursive: true, force: true })
})

let proximo = 9000
function abrirAba(cardId: string | null = null, projeto = adicionarProjeto(novaPasta())): { id: number; projeto: string; pasta: string } {
  const id = proximo++
  registrarTerminalIa(id, cardId, 'Padrão', null)
  registrarTarefaDaAba(id, { dono: 1, cardId, projetoId: projeto.id, pasta: projeto.pasta })
  return { id, projeto: projeto.id, pasta: projeto.pasta }
}
const mandar = (id: number, prompt: string, extra: object = {}): string | null => cardDoPedido(id, { hook_event_name: 'UserPromptSubmit', prompt, ...extra })
const cardDe = (id: number) => lerCard(dadosDoTerminal(id)!.cardId!)!.card

test('pedido em aba sem card abre um em progresso, no projeto da aba', () => {
  const aba = abrirAba()
  const aviso = mandar(aba.id, 'arruma o login\ncom detalhes')
  const card = cardDe(aba.id)
  assert.equal(card.coluna, 'Em progresso')
  assert.equal(card.projetoId, aba.projeto)
  assert.equal(card.titulo, 'arruma o login')
  assert.match(aviso ?? '', new RegExp(card.id))
})

test('os pedidos seguintes não duplicam e avisam qual é o card', () => {
  const aba = abrirAba()
  mandar(aba.id, 'cria a tela de perfil')
  const antes = listarCards().length
  const { id } = cardDe(aba.id)
  for (const p of ['sim', 'agora muda a cor do botão', '<agent-message from="x">laudo</agent-message>']) mandar(aba.id, p)
  assert.equal(listarCards().length, antes)
  assert.match(mandar(aba.id, 'e o título?') ?? '', new RegExp(`${id}.*comecar: true`))
})

test('card já em Feito: confirmação fica nele, tarefa nova abre outro', () => {
  const aba = abrirAba()
  mandar(aba.id, 'primeira tarefa')
  const primeiro = cardDe(aba.id).id
  moverCard(primeiro, 'Feito', 0, 'voce')
  mandar(aba.id, 'sim, pode mandar')
  assert.equal(cardDe(aba.id).id, primeiro)
  mandar(aba.id, 'segunda tarefa')
  assert.notEqual(cardDe(aba.id).id, primeiro)
})

test('cumprimento, bot e laudo de subagente não abrem card', () => {
  const aba = abrirAba()
  const antes = listarCards().length
  mandar(aba.id, 'oi, bom dia')
  mandar(aba.id, '<task-notification>fim</task-notification>')
  pedidoVemDeBot(aba.id)
  mandar(aba.id, 'resuma os commits de ontem')
  assert.equal(listarCards().length, antes)
  mandar(aba.id, 'agora conserta o build')
  assert.equal(listarCards().length, antes + 1)
})

test('card citado é usado no lugar de um novo, mas não o de outro projeto', () => {
  const aba = abrirAba()
  const solto = criarCard({ titulo: 'solto' }, 'voce')
  mandar(aba.id, `vamos no ${solto.id.toLowerCase()}`)
  assert.equal(cardDe(aba.id).id, solto.id)
  assert.equal(cardDe(aba.id).projetoId, aba.projeto)
  const outra = abrirAba()
  assert.equal(assumirCard(outra.id, solto.id), false)
  mandar(outra.id, `faz igual ao ${solto.id}`)
  assert.notEqual(cardDe(outra.id).id, solto.id)
})

test('fim da conversa solta o card; retomar a mesma conversa volta a ele', () => {
  const aba = abrirAba()
  const sessao = { session_id: '11111111-2222-4333-8444-555555555555', cwd: aba.pasta }
  mandar(aba.id, 'tarefa longa', sessao)
  receberHook(aba.id, { hook_event_name: 'UserPromptSubmit', prompt: 'tarefa longa', ...sessao })
  const { id } = cardDe(aba.id)
  receberHook(aba.id, { hook_event_name: 'SessionEnd', ...sessao })
  assert.equal(dadosDoTerminal(aba.id)!.cardId, null)
  mandar(aba.id, 'continua a parte dois', sessao)
  assert.equal(cardDe(aba.id).id, id)
})

test('título curto e segredo mascarado', () => {
  assert.ok(tituloDoPedido('palavra '.repeat(40)).length <= 91)
  assert.equal(ehContinuacao('sim, faz o login'), false)
  const aba = abrirAba()
  const segredo = 'ghp_' + 'a1B2'.repeat(9)
  mandar(aba.id, `usa o token ${segredo} no deploy`)
  assert.ok(!JSON.stringify(cardDe(aba.id)).includes(segredo))
})
