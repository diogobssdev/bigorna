import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { abrirBanco, fecharBanco } from '../src/main/banco.ts'
import { adicionarProjeto, configurarProjeto, criarCard } from '../src/main/kanban.ts'
import {
  checkpointManual,
  criarCheckpoint,
  iniciarGitNoProjeto,
  linhaDoTempo,
  protegerCheckpoint,
  voltarAoCheckpoint
} from '../src/main/checkpoints.ts'
import { PREFIXO_REF } from '../src/main/checkpointsGit.ts'
import { rodarGit } from '../src/main/rodarGit.ts'
import { commitar, escrever, repoTemporario } from './ajuda.ts'

before(() => {
  abrirBanco(':memory:')
})
after(() => fecharBanco())

test('linha do tempo conta o que mudou depois de cada checkpoint, e voltar pode ser desfeito', async () => {
  const repo = await repoTemporario()
  try {
    escrever(repo.pasta, 'a.txt', 'um\n')
    await commitar(repo.pasta, 'base')
    const projeto = adicionarProjeto(repo.pasta)
    const card = criarCard({ titulo: 'Tarefa', projetoId: projeto.id }, 'voce')

    const inicio = await criarCheckpoint({ projetoId: projeto.id, pasta: repo.pasta, cardId: card.id, origem: 'tarefa', descricao: 'Início' })
    assert.ok(inicio)
    escrever(repo.pasta, 'a.txt', 'dois\n')
    escrever(repo.pasta, 'b.txt', 'novo\n')

    let linha = await linhaDoTempo(projeto.id)
    assert.equal(linha.estado, 'ok')
    assert.equal(linha.checkpoints[0].mudadosDepois, 2)
    assert.equal(linha.checkpoints[0].tituloCard, 'Tarefa')

    const volta = await voltarAoCheckpoint(inicio.id)
    assert.equal(readFileSync(join(repo.pasta, 'a.txt'), 'utf8'), 'um\n')
    assert.equal(volta.seguranca.origem, 'antes-de-voltar')
    assert.equal(volta.commitsDepois, false)

    await voltarAoCheckpoint(volta.seguranca.id)
    assert.equal(readFileSync(join(repo.pasta, 'a.txt'), 'utf8'), 'dois\n')
    assert.equal(readFileSync(join(repo.pasta, 'b.txt'), 'utf8'), 'novo\n')

    linha = await linhaDoTempo(projeto.id)
    assert.equal(linha.checkpoints.length, 3)
  } finally {
    repo.apagar()
  }
})

test('limpeza guarda só os últimos N e respeita os protegidos', async () => {
  const repo = await repoTemporario()
  try {
    escrever(repo.pasta, 'a.txt', 'x\n')
    await commitar(repo.pasta, 'base')
    const projeto = adicionarProjeto(repo.pasta)
    configurarProjeto(projeto.id, { checkpointsMax: 5 })
    const primeiro = await checkpointManual(projeto.id, 'protegido')
    protegerCheckpoint(primeiro.id)
    for (let i = 0; i < 7; i++) await checkpointManual(projeto.id, `n${i}`)
    const linha = await linhaDoTempo(projeto.id)
    assert.equal(linha.checkpoints.length, 6, '5 mais recentes + o protegido')
    assert.ok(linha.checkpoints.some((c) => c.id === primeiro.id))
    const refs = (await rodarGit(repo.pasta, ['for-each-ref', '--format=%(refname)', PREFIXO_REF])).split('\n')
    assert.equal(refs.length, 6)
  } finally {
    repo.apagar()
  }
})

test('pasta sem git avisa e pode virar repositório', async () => {
  const repo = await repoTemporario()
  try {
    // Tira o .git para simular uma pasta comum.
    const { rmSync } = await import('node:fs')
    rmSync(join(repo.pasta, '.git'), { recursive: true, force: true })
    const projeto = adicionarProjeto(repo.pasta)
    assert.equal((await linhaDoTempo(projeto.id)).estado, 'sem-git')
    await assert.rejects(checkpointManual(projeto.id, ''), /não é um repositório git/)
    await iniciarGitNoProjeto(projeto.id)
    assert.equal((await linhaDoTempo(projeto.id)).estado, 'ok')
    escrever(repo.pasta, 'x.txt', 'x\n')
    const criado = await checkpointManual(projeto.id, '')
    assert.equal(criado.head, null)
  } finally {
    repo.apagar()
  }
})
