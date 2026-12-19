import { test } from 'node:test'
import assert from 'node:assert/strict'
import { ErroGit, rodarGit } from '../src/main/rodarGit.ts'
import { commitar, escrever, repoTemporario } from './ajuda.ts'

test('rodarGit devolve a saída e aceita entrada e ambiente', async () => {
  const repo = await repoTemporario()
  try {
    escrever(repo.pasta, 'a.txt', 'um\n')
    await commitar(repo.pasta, 'primeiro')
    assert.equal(await rodarGit(repo.pasta, ['log', '--format=%s']), 'primeiro')
    const hash = await rodarGit(repo.pasta, ['hash-object', '--stdin'], { entrada: 'oi\n' })
    assert.match(hash, /^[0-9a-f]{40}$/)
    const nome = await rodarGit(repo.pasta, ['var', 'GIT_AUTHOR_IDENT'], { env: { GIT_AUTHOR_NAME: 'Outro' } })
    assert.match(nome, /^Outro /)
  } finally {
    repo.apagar()
  }
})

test('rodarGit falha com ErroGit e a mensagem do git', async () => {
  const repo = await repoTemporario()
  try {
    await assert.rejects(rodarGit(repo.pasta, ['rev-parse', '--verify', 'naoexiste']), (erro: unknown) => {
      return erro instanceof ErroGit && erro.message.startsWith('Git:')
    })
  } finally {
    repo.apagar()
  }
})
