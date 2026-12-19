import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  PREFIXO_REF,
  apagarRefs,
  arvoreAtual,
  arvoreComCaminhos,
  commitarCaminhos,
  fotografar,
  mudancasEntre,
  raizDoRepo,
  voltarPara
} from '../src/main/checkpointsGit.ts'
import { rodarGit } from '../src/main/rodarGit.ts'
import { commitar, escrever, repoTemporario } from './ajuda.ts'

const ler = (pasta: string, caminho: string): string => readFileSync(join(pasta, caminho), 'utf8')
const status = (pasta: string): Promise<string> => rodarGit(pasta, ['status', '--porcelain=v1', '-uall'], { bruto: true })

async function repoComBase(): Promise<{ pasta: string; apagar: () => void }> {
  const repo = await repoTemporario()
  escrever(repo.pasta, '.gitignore', 'segredo.env\n')
  escrever(repo.pasta, 'a.txt', 'a original\n')
  escrever(repo.pasta, 'pasta/b.txt', 'b original\n')
  escrever(repo.pasta, 'vai-sumir.txt', 'sumindo\n')
  await commitar(repo.pasta, 'base')
  return repo
}

test('raizDoRepo reconhece repositório e pasta comum', async () => {
  const repo = await repoTemporario()
  try {
    escrever(repo.pasta, 'sub/x.txt', 'x')
    assert.equal((await raizDoRepo(join(repo.pasta, 'sub')))?.toLowerCase(), repo.pasta.toLowerCase())
    assert.equal(await raizDoRepo(join(repo.pasta, 'nao-existe')), null)
  } finally {
    repo.apagar()
  }
})

test('fotografar guarda mudado, novo e apagado sem tocar no índice, na branch nem nos arquivos', async () => {
  const repo = await repoComBase()
  try {
    escrever(repo.pasta, 'a.txt', 'a mudado\n')
    escrever(repo.pasta, 'novo [1] á.txt', 'novo\n')
    escrever(repo.pasta, 'segredo.env', 'TOKEN=1\n')
    await rodarGit(repo.pasta, ['rm', '-q', '--cached', 'vai-sumir.txt'])
    const headAntes = await rodarGit(repo.pasta, ['rev-parse', 'HEAD'])
    const statusAntes = await status(repo.pasta)

    const foto = await fotografar(repo.pasta, 'teste')

    assert.equal(await status(repo.pasta), statusAntes, 'índice e pasta continuam iguais')
    assert.equal(await rodarGit(repo.pasta, ['rev-parse', 'HEAD']), headAntes, 'HEAD não anda')
    assert.equal(foto.head, headAntes)
    assert.ok(foto.ref.startsWith(PREFIXO_REF))
    assert.equal(await rodarGit(repo.pasta, ['rev-parse', foto.ref]), foto.commit)
    assert.equal(await rodarGit(repo.pasta, ['show', `${foto.commit}:a.txt`]), 'a mudado')
    assert.equal(await rodarGit(repo.pasta, ['show', `${foto.commit}:novo [1] á.txt`]), 'novo')
    // vai-sumir.txt saiu do índice mas continua no disco: o checkpoint guarda o que está na pasta.
    assert.equal(await rodarGit(repo.pasta, ['show', `${foto.commit}:vai-sumir.txt`]), 'sumindo')
    await assert.rejects(rodarGit(repo.pasta, ['show', `${foto.commit}:segredo.env`]), 'ignorado fica de fora')
    assert.equal(await rodarGit(repo.pasta, ['stash', 'list']), '', 'nada no stash')
    assert.equal(await rodarGit(repo.pasta, ['log', '--format=%s']), 'base', 'histórico da branch intacto')
  } finally {
    repo.apagar()
  }
})

test('voltarPara restaura, apaga o que é novo, preserva ignorados e pode ser desfeito', async () => {
  const repo = await repoComBase()
  try {
    escrever(repo.pasta, 'segredo.env', 'TOKEN=1\n')
    const antes = await fotografar(repo.pasta, 'antes da tarefa')

    // A "tarefa": muda, cria, apaga.
    escrever(repo.pasta, 'a.txt', 'a da IA\n')
    escrever(repo.pasta, 'nova/pasta/c.txt', 'c\n')
    escrever(repo.pasta, 'segredo.env', 'TOKEN=2\n')
    await rodarGit(repo.pasta, ['rm', '-q', 'pasta/b.txt'])
    assert.equal(existsSync(join(repo.pasta, 'pasta/b.txt')), false)

    const agora = await fotografar(repo.pasta, 'antes de voltar')
    const resultado = await voltarPara(repo.pasta, antes.arvore, agora.arvore)

    assert.deepEqual(resultado, { restaurados: 2, apagados: 1 })
    assert.equal(ler(repo.pasta, 'a.txt'), 'a original\n')
    assert.equal(ler(repo.pasta, 'pasta/b.txt'), 'b original\n')
    assert.equal(existsSync(join(repo.pasta, 'nova')), false, 'pasta vazia some')
    assert.equal(ler(repo.pasta, 'segredo.env'), 'TOKEN=2\n', 'ignorado não é tocado')
    assert.equal(await arvoreAtual(repo.pasta), antes.arvore)

    // Desfazer a volta: o checkpoint "antes de voltar" traz a tarefa de novo.
    await voltarPara(repo.pasta, agora.arvore, await arvoreAtual(repo.pasta))
    assert.equal(ler(repo.pasta, 'a.txt'), 'a da IA\n')
    assert.equal(ler(repo.pasta, 'nova/pasta/c.txt'), 'c\n')
    assert.equal(existsSync(join(repo.pasta, 'pasta/b.txt')), false)
  } finally {
    repo.apagar()
  }
})

test('voltar não mexe em commits que a IA fez: só os arquivos', async () => {
  const repo = await repoComBase()
  try {
    const antes = await fotografar(repo.pasta, 'antes')
    escrever(repo.pasta, 'a.txt', 'commitado pela IA\n')
    await commitar(repo.pasta, 'commit da IA')
    const head = await rodarGit(repo.pasta, ['rev-parse', 'HEAD'])
    await voltarPara(repo.pasta, antes.arvore, await arvoreAtual(repo.pasta))
    assert.equal(ler(repo.pasta, 'a.txt'), 'a original\n')
    assert.equal(await rodarGit(repo.pasta, ['rev-parse', 'HEAD']), head)
  } finally {
    repo.apagar()
  }
})

test('funciona num repositório sem nenhum commit', async () => {
  const repo = await repoTemporario()
  try {
    escrever(repo.pasta, 'x.txt', 'x\n')
    const foto = await fotografar(repo.pasta, 'primeiro')
    assert.equal(foto.head, null)
    escrever(repo.pasta, 'x.txt', 'y\n')
    escrever(repo.pasta, 'z.txt', 'z\n')
    await voltarPara(repo.pasta, foto.arvore, await arvoreAtual(repo.pasta))
    assert.equal(ler(repo.pasta, 'x.txt'), 'x\n')
    assert.equal(existsSync(join(repo.pasta, 'z.txt')), false)
  } finally {
    repo.apagar()
  }
})

test('mudancasEntre conta criados, mudados e apagados', async () => {
  const repo = await repoComBase()
  try {
    const antes = await fotografar(repo.pasta, 'antes')
    escrever(repo.pasta, 'a.txt', 'outro\n')
    escrever(repo.pasta, 'n.txt', 'n\n')
    await rodarGit(repo.pasta, ['rm', '-q', 'vai-sumir.txt'])
    const lista = await mudancasEntre(repo.pasta, antes.arvore, await arvoreAtual(repo.pasta))
    assert.deepEqual(
      lista.map((m) => `${m.status} ${m.caminho}`).sort(),
      ['A n.txt', 'D vai-sumir.txt', 'M a.txt']
    )
  } finally {
    repo.apagar()
  }
})

test('commitarCaminhos commita só os escolhidos, inclusive novo e apagado', async () => {
  const repo = await repoComBase()
  try {
    escrever(repo.pasta, 'a.txt', 'a novo\n')
    escrever(repo.pasta, 'pasta/b.txt', 'b novo\n')
    escrever(repo.pasta, 'criado.txt', 'criado\n')
    await rodarGit(repo.pasta, ['rm', '-q', '--cached', 'vai-sumir.txt'])
    const { unlinkSync } = await import('node:fs')
    unlinkSync(join(repo.pasta, 'vai-sumir.txt'))
    // Algo que já estava no índice e não foi escolhido continua lá.
    escrever(repo.pasta, 'preparado.txt', 'preparado\n')
    await rodarGit(repo.pasta, ['add', 'preparado.txt'])

    const hash = await commitarCaminhos(repo.pasta, ['a.txt', 'criado.txt', 'vai-sumir.txt'], 'feat: teste')
    assert.match(hash, /^[0-9a-f]{40}$/)
    const arquivos = (await rodarGit(repo.pasta, ['show', '--name-status', '--format=', 'HEAD'])).split('\n').sort()
    assert.deepEqual(arquivos, ['A\tcriado.txt', 'D\tvai-sumir.txt', 'M\ta.txt'])
    assert.equal(await rodarGit(repo.pasta, ['log', '-1', '--format=%s']), 'feat: teste')
    const resto = await status(repo.pasta)
    assert.match(resto, /^ M pasta\/b\.txt$/m)
    assert.match(resto, /^A  preparado\.txt$/m)
  } finally {
    repo.apagar()
  }
})

test('arvoreComCaminhos traz só os caminhos aprovados para a base', async () => {
  const repo = await repoComBase()
  try {
    const base = await fotografar(repo.pasta, 'base')
    escrever(repo.pasta, 'a.txt', 'aprovado\n')
    escrever(repo.pasta, 'pasta/b.txt', 'não aprovado\n')
    const nova = await arvoreComCaminhos(repo.pasta, base.arvore, ['a.txt'])
    const resto = await mudancasEntre(repo.pasta, nova, await arvoreAtual(repo.pasta))
    assert.deepEqual(resto.map((m) => m.caminho), ['pasta/b.txt'])
  } finally {
    repo.apagar()
  }
})

test('apagarRefs tira só refs de checkpoint', async () => {
  const repo = await repoComBase()
  try {
    const foto = await fotografar(repo.pasta, 'x')
    await apagarRefs(repo.pasta, [foto.ref, 'refs/heads/main'])
    assert.equal(await rodarGit(repo.pasta, ['for-each-ref', PREFIXO_REF]), '')
    assert.ok(await rodarGit(repo.pasta, ['rev-parse', 'refs/heads/main']))
  } finally {
    repo.apagar()
  }
})
