import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, readFileSync, rmSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { PASTA_PRINTS, descartarPrint, ehPrintDaBigorna, limparPrintsAntigos, salvarPrint } from '../src/main/prints.ts'
import { cliNaArvore, type Processo } from '../src/main/processos.ts'
import { adaptadorPara, citarCaminho } from '../src/shared/clisImagem.ts'

const PNG = Buffer.from('89504e470d0a1a0a', 'hex')

function pastaTemporaria(): string {
  return mkdtempSync(join(tmpdir(), 'bigorna-prints-'))
}

test('print vai para .bigorna/screenshots, que se ignora sozinha no git', () => {
  const base = pastaTemporaria()
  try {
    const caminho = salvarPrint(base, PNG, new Date(2026, 11, 19, 9, 5, 7))
    assert.match(caminho, /[\\/]\.bigorna[\\/]screenshots[\\/]print-20261219-090507-[0-9a-f]{6}\.png$/)
    assert.deepEqual(readFileSync(caminho), PNG)
    assert.match(readFileSync(join(base, '.bigorna', '.gitignore'), 'utf8'), /^\*$/m)
    assert.throws(() => salvarPrint(base, Buffer.alloc(0)), /vazia/)
  } finally {
    rmSync(base, { recursive: true, force: true })
  }
})

test('descartar e limpar só tocam nos prints da Bigorna', () => {
  const base = pastaTemporaria()
  try {
    const meu = salvarPrint(base, PNG)
    const alheio = join(base, PASTA_PRINTS, 'foto-da-pessoa.png')
    writeFileSync(alheio, PNG)
    const fora = join(base, 'print-20261219-090507-abcdef.png')
    writeFileSync(fora, PNG)

    assert.equal(ehPrintDaBigorna(base, fora), false, 'mesmo nome fora da pasta não conta')
    assert.equal(ehPrintDaBigorna(base, join(base, PASTA_PRINTS, '..', '..', 'print-20261219-090507-abcdef.png')), false)
    assert.equal(descartarPrint(base, alheio), false)
    assert.equal(descartarPrint(base, fora), false)
    assert.ok(existsSync(alheio) && existsSync(fora))

    const velho = salvarPrint(base, PNG)
    const oitoDias = (Date.now() - 8 * 24 * 60 * 60 * 1000) / 1000
    utimesSync(velho, oitoDias, oitoDias)
    utimesSync(alheio, oitoDias, oitoDias)
    assert.equal(limparPrintsAntigos(base), 1)
    assert.ok(!existsSync(velho) && existsSync(meu) && existsSync(alheio))

    assert.equal(descartarPrint(base, meu), true)
    assert.ok(!existsSync(meu))
    assert.equal(limparPrintsAntigos(join(base, 'nao-existe')), 0)
  } finally {
    rmSync(base, { recursive: true, force: true })
  }
})

test('acha a CLI na árvore de processos do shell, a mais funda primeiro', () => {
  const processos: Processo[] = [
    { pid: 10, pai: 1, nome: 'pwsh.exe', linha: 'pwsh -NoLogo' },
    { pid: 11, pai: 10, nome: 'node.exe', linha: 'node C:\\Users\\x\\AppData\\Roaming\\npm\\node_modules\\@google\\gemini-cli\\dist\\index.js' },
    { pid: 20, pai: 1, nome: 'pwsh.exe', linha: 'pwsh' },
    { pid: 21, pai: 20, nome: 'claude.exe', linha: 'claude --permission-mode default' },
    { pid: 22, pai: 21, nome: 'codex.exe', linha: 'codex' },
    { pid: 30, pai: 1, nome: 'pwsh.exe', linha: 'pwsh' },
    { pid: 31, pai: 30, nome: 'git.exe', linha: 'git status' },
    { pid: 40, pai: 40, nome: 'System Idle Process', linha: '' }
  ]
  assert.equal(cliNaArvore(processos, 10), 'gemini')
  assert.equal(cliNaArvore(processos, 20), 'codex', 'o Codex aberto de dentro do Claude é o que está na frente')
  assert.equal(cliNaArvore(processos, 30), null)
  assert.equal(cliNaArvore(processos, 40), null)
  assert.equal(cliNaArvore(processos, 999), null)
})

test('adaptadores: Claude e Codex recebem o caminho; Gemini e shell só com aviso', () => {
  assert.equal(citarCaminho('C:\\a b\\x.png'), '"C:\\a b\\x.png"')
  assert.equal(adaptadorPara('claude').entrega, 'caminho')
  assert.equal(adaptadorPara('claude').aviso, '')
  assert.equal(adaptadorPara('codex').entrega, 'caminho')
  assert.notEqual(adaptadorPara('codex').aviso, '')
  assert.equal(adaptadorPara('gemini').entrega, 'nenhuma')
  assert.equal(adaptadorPara('gemini').formato('C:\\x.png'), '@C:\\x.png')
  assert.equal(adaptadorPara(null).entrega, 'nenhuma')
})
