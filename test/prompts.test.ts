import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { abrirBanco, fecharBanco } from '../src/main/banco.ts'
import { adicionarProjeto } from '../src/main/kanban.ts'
import {
  criarPrompt,
  editarPrompt,
  importarPrompts,
  listarPrompts,
  removerPrompt,
  restaurarIniciais,
  semearPromptsIniciais
} from '../src/main/prompts.ts'
import { PROMPTS_INICIAIS } from '../src/main/promptsIniciais.ts'
import {
  atalhoDoEvento,
  buscarPrompts,
  extrairVariaveis,
  lerArquivoPrompts,
  normalizarAtalho,
  paraArquivo,
  preencher
} from '../src/shared/prompts.ts'

const pastas: string[] = []
before(() => {
  abrirBanco(':memory:')
})
after(() => {
  fecharBanco()
  for (const p of pastas) rmSync(p, { recursive: true, force: true })
})

function projetoNovo(): string {
  // O id do projeto sai do relógio em milissegundos: dois no mesmo instante colidiriam.
  const ate = Date.now() + 2
  while (Date.now() < ate);
  const pasta = mkdtempSync(join(tmpdir(), 'bigorna-prompts-'))
  pastas.push(pasta)
  return adicionarProjeto(pasta).id
}

test('variáveis: acha na ordem, sem repetir, e preenche só as que têm valor', () => {
  const texto = 'Revise {{arquivo}} e {{ erro }}; de novo {{arquivo}}. Chaves soltas {nao} ficam.'
  assert.deepEqual(extrairVariaveis(texto), ['arquivo', 'erro'])
  assert.equal(preencher(texto, { arquivo: 'app.ts' }), 'Revise app.ts e {{ erro }}; de novo app.ts. Chaves soltas {nao} ficam.')
  // Valor com $ não pode virar padrão de substituição.
  assert.equal(preencher('{{x}}', { x: '$& $1' }), '$& $1')
  assert.deepEqual(extrairVariaveis('{{função_alvo}}'), ['função_alvo'])
})

test('atalhos: só Ctrl+Shift com letra ou número, e nunca os do app', () => {
  assert.equal(normalizarAtalho(' ctrl + shift + r '), 'Ctrl+Shift+R')
  assert.equal(normalizarAtalho('Shift+Ctrl+7'), 'Ctrl+Shift+7')
  assert.equal(normalizarAtalho(''), '')
  assert.equal(normalizarAtalho('Ctrl+R'), null)
  assert.equal(normalizarAtalho('Ctrl+Shift+F'), null)
  assert.equal(normalizarAtalho('Ctrl+Alt+Shift+R'), null)
  const evento = { ctrlKey: true, shiftKey: true, altKey: false, metaKey: false }
  assert.equal(atalhoDoEvento({ ...evento, code: 'Digit1' }), 'Ctrl+Shift+1')
  assert.equal(atalhoDoEvento({ ...evento, code: 'KeyV' }), null)
  assert.equal(atalhoDoEvento({ ...evento, altKey: true, code: 'KeyR' }), null)
})

test('busca ignora acento e pesa o nome acima do texto', () => {
  const lista = [
    { nome: 'Outro', descricao: '', tags: [], texto: 'fala de testes no meio' },
    { nome: 'Escrever os testes', descricao: '', tags: ['qualidade'], texto: '' },
    { nome: 'Explicar função', descricao: '', tags: [], texto: '' }
  ]
  assert.deepEqual(buscarPrompts(lista, 'testes').map((p) => p.nome), ['Escrever os testes', 'Outro'])
  assert.deepEqual(buscarPrompts(lista, 'funcao').map((p) => p.nome), ['Explicar função'])
  assert.deepEqual(buscarPrompts(lista, '#quali').map((p) => p.nome), ['Escrever os testes'])
  assert.equal(buscarPrompts(lista, 'nada disso').length, 0)
})

test('pacote inicial entra uma vez, e apagar um não o traz de volta sozinho', () => {
  semearPromptsIniciais()
  semearPromptsIniciais()
  const globais = listarPrompts(null)
  assert.equal(globais.length, PROMPTS_INICIAIS.length)
  assert.ok(globais.every((p) => p.inicial && p.projetoId === null))

  const revisar = globais.find((p) => p.nome === 'Revisar este código')
  assert.ok(revisar)
  removerPrompt(revisar.id)
  semearPromptsIniciais()
  assert.equal(listarPrompts(null).length, PROMPTS_INICIAIS.length - 1)
  assert.equal(restaurarIniciais(), 1)
  assert.equal(listarPrompts(null).length, PROMPTS_INICIAIS.length)
})

test('atalho não se repete no mesmo contexto; prompt de projeto só aparece no projeto', () => {
  const projeto = projetoNovo()
  const outro = projetoNovo()
  const meu = criarPrompt({ projetoId: projeto, nome: 'Deploy', descricao: '', atalho: 'ctrl+shift+9', tags: ['#Ops', 'ops'], texto: 'faz o deploy' })
  assert.equal(meu.atalho, 'Ctrl+Shift+9')
  assert.deepEqual(meu.tags, ['ops'])

  // Global com a mesma tecla brigaria com o do projeto.
  assert.throws(() => criarPrompt({ projetoId: null, nome: 'X', descricao: '', atalho: 'Ctrl+Shift+9', tags: [], texto: 'x' }), /já é o atalho de "Deploy"/)
  // Em outro projeto pode.
  criarPrompt({ projetoId: outro, nome: 'Deploy 2', descricao: '', atalho: 'Ctrl+Shift+9', tags: [], texto: 'y' })
  // Repetir o do pacote inicial (Ctrl+Shift+R) não pode.
  assert.throws(() => criarPrompt({ projetoId: projeto, nome: 'Z', descricao: '', atalho: 'Ctrl+Shift+R', tags: [], texto: 'z' }), /já é o atalho/)
  assert.throws(() => criarPrompt({ projetoId: projeto, nome: '', descricao: '', atalho: '', tags: [], texto: 'z' }), /Nome é obrigatório/)

  assert.ok(listarPrompts(projeto).some((p) => p.id === meu.id))
  assert.ok(!listarPrompts(outro).some((p) => p.id === meu.id))
  assert.ok(!listarPrompts(null).some((p) => p.id === meu.id))
  assert.equal(listarPrompts(projeto)[0].projetoId, projeto, 'os do projeto vêm primeiro')

  const editado = editarPrompt(meu.id, { projetoId: projeto, nome: 'Deploy', descricao: 'd', atalho: 'Ctrl+Shift+9', tags: [], texto: 'novo' })
  assert.equal(editado.texto, 'novo')
})

test('arquivo: exporta, lê de volta e importa sem repetir nem roubar atalho', () => {
  const projeto = projetoNovo()
  const origem = criarPrompt({ projetoId: projeto, nome: 'Compartilhado', descricao: 'd', atalho: 'Ctrl+Shift+8', tags: ['a'], texto: 'Use {{arquivo}}' })
  const arquivo = JSON.stringify(paraArquivo([origem]))
  assert.ok(!arquivo.includes(origem.id), 'id e projeto não vão para o arquivo')

  const lidos = lerArquivoPrompts(`\uFEFF${arquivo}`)
  assert.deepEqual(lidos, [{ nome: 'Compartilhado', descricao: 'd', atalho: 'Ctrl+Shift+8', tags: ['a'], texto: 'Use {{arquivo}}' }])

  // No mesmo projeto: igual, fica de fora.
  assert.deepEqual(importarPrompts(lidos, projeto), { importados: 0, repetidos: 0 + 1, semAtalho: 0 })
  // Como global: o atalho já é do prompt do projeto, então entra sem atalho.
  assert.deepEqual(importarPrompts(lidos, null), { importados: 1, repetidos: 0, semAtalho: 1 })
  assert.equal(listarPrompts(null).find((p) => p.nome === 'Compartilhado')?.atalho, '')

  assert.throws(() => lerArquivoPrompts('{"formato":"outro","prompts":[]}'), /não é de prompts/)
  assert.throws(() => lerArquivoPrompts('não é json'), /JSON válido/)
  assert.throws(() => lerArquivoPrompts('{"formato":"bigorna-prompts","versao":2,"prompts":[]}'), /versão mais nova/)
  const sujo = lerArquivoPrompts(
    JSON.stringify({ formato: 'bigorna-prompts', versao: 1, prompts: [{ nome: 'ok', texto: 't', atalho: 'Ctrl+Shift+F', id: 'x' }, { nome: 'sem texto' }] })
  )
  assert.deepEqual(sujo, [{ nome: 'ok', texto: 't', descricao: '', atalho: '', tags: [] }])
})
