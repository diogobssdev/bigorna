import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { abrirBanco, fecharBanco } from '../src/main/banco.ts'
import { adicionarProjeto, criarCard, lerCard, moverCard } from '../src/main/kanban.ts'
import {
  aoTerminarTarefa,
  aprovar,
  avisosRevisao,
  desfazer,
  esquecerTarefaDaAba,
  garantirBase,
  lerRevisao,
  marcarInicio,
  registrarTarefaDaAba
} from '../src/main/revisao.ts'
import { rodarGit } from '../src/main/rodarGit.ts'
import { commitar, escrever, repoTemporario } from './ajuda.ts'

before(() => {
  abrirBanco(':memory:')
})
after(() => fecharBanco())

const DONO = 7

async function cenario(): Promise<{ pasta: string; apagar: () => void; cardId: string; terminal: number }> {
  const repo = await repoTemporario()
  escrever(repo.pasta, 'a.txt', 'a\n')
  escrever(repo.pasta, 'b.txt', 'b\n')
  // Trabalho da pessoa antes da tarefa, ainda sem commit: nunca pode se perder.
  escrever(repo.pasta, 'meu.txt', 'meu rascunho\n')
  await rodarGit(repo.pasta, ['add', 'a.txt', 'b.txt'])
  await rodarGit(repo.pasta, ['commit', '-q', '-m', 'base'])
  const projeto = adicionarProjeto(repo.pasta)
  const card = criarCard({ titulo: 'Adiciona saudação', projetoId: projeto.id }, 'voce')
  moverCard(card.id, 'Em progresso', 0, 'voce')
  const terminal = Math.floor(Math.random() * 1e6)
  registrarTarefaDaAba(terminal, { dono: DONO, cardId: card.id, projetoId: null, pasta: repo.pasta })
  await garantirBase(terminal)
  return { ...repo, cardId: card.id, terminal }
}

test('fim da tarefa avisa só quando há mudança, e a revisão mostra só o que a IA mudou', async () => {
  const c = await cenario()
  try {
    const avisos: number[] = []
    const ouvir = ({ terminalId }: { terminalId: number }): number => avisos.push(terminalId)
    avisosRevisao.on('pronta', ouvir)
    await aoTerminarTarefa(c.terminal)
    assert.deepEqual(avisos, [], 'sem mudança, sem painel')

    escrever(c.pasta, 'a.txt', 'a da IA\n')
    escrever(c.pasta, 'novo.txt', 'novo\n')
    await aoTerminarTarefa(c.terminal)
    assert.deepEqual(avisos, [c.terminal])
    avisosRevisao.off('pronta', ouvir)

    const revisao = await lerRevisao(c.terminal, DONO)
    assert.equal(revisao.estado, 'ok')
    assert.deepEqual(revisao.arquivos.map((a) => a.caminho).sort(), ['a.txt', 'novo.txt'], 'meu.txt era de antes: não aparece')
    assert.equal(revisao.mensagemSugerida, `feat: adiciona saudação (${c.cardId})`)
    assert.equal(lerCard(c.cardId)?.card.checkpointId, revisao.checkpoint?.id)
    await assert.rejects(lerRevisao(c.terminal, 99), /não está mais aberta/, 'outra janela não lê')
  } finally {
    esquecerTarefaDaAba(c.terminal)
    c.apagar()
  }
})

test('aprovar parte: commit só dos escolhidos, card em Feito, e o resto continua para revisar', async () => {
  const c = await cenario()
  try {
    escrever(c.pasta, 'a.txt', 'a da IA\n')
    escrever(c.pasta, 'novo.txt', 'novo\n')
    const { commit } = await aprovar(c.terminal, DONO, ['a.txt'], 'feat: muda a')
    assert.equal(await rodarGit(c.pasta, ['show', '--name-only', '--format=%s', commit]), 'feat: muda a\n\na.txt')
    const card = lerCard(c.cardId)!.card
    assert.equal(card.coluna, 'Feito')
    assert.equal(card.commitAprovado, commit)

    const resto = await lerRevisao(c.terminal, DONO)
    assert.deepEqual(resto.arquivos.map((a) => a.caminho), ['novo.txt'])
    assert.equal(resto.jaAprovou, true)

    // Desfazer agora descarta só o resto: o aprovado fica, o card fica em Feito.
    await desfazer(c.terminal, DONO)
    assert.equal(existsSync(join(c.pasta, 'novo.txt')), false)
    assert.equal(readFileSync(join(c.pasta, 'a.txt'), 'utf8'), 'a da IA\n')
    assert.equal(readFileSync(join(c.pasta, 'meu.txt'), 'utf8'), 'meu rascunho\n')
    assert.equal(lerCard(c.cardId)!.card.coluna, 'Feito')
    await assert.rejects(aprovar(c.terminal, DONO, ['../fora.txt'], 'x'), /não está mais entre as mudanças/)
  } finally {
    esquecerTarefaDaAba(c.terminal)
    c.apagar()
  }
})

test('desfazer sem aprovar volta tudo, preserva o trabalho de antes e o card vai para A fazer', async () => {
  const c = await cenario()
  try {
    escrever(c.pasta, 'b.txt', 'estragado\n')
    escrever(c.pasta, 'lixo.txt', 'lixo\n')
    const volta = await desfazer(c.terminal, DONO)
    assert.equal(readFileSync(join(c.pasta, 'b.txt'), 'utf8'), 'b\n')
    assert.equal(existsSync(join(c.pasta, 'lixo.txt')), false)
    assert.equal(readFileSync(join(c.pasta, 'meu.txt'), 'utf8'), 'meu rascunho\n')
    assert.equal(lerCard(c.cardId)!.card.coluna, 'A fazer')
    assert.equal(volta.seguranca.origem, 'antes-de-voltar')
  } finally {
    esquecerTarefaDaAba(c.terminal)
    c.apagar()
  }
})

test('aba sem checkpoint de início pode marcar o início na mão', async () => {
  const repo = await repoTemporario()
  try {
    escrever(repo.pasta, 'x.txt', 'x\n')
    await commitar(repo.pasta, 'base')
    adicionarProjeto(repo.pasta)
    registrarTarefaDaAba(4242, { dono: DONO, cardId: null, projetoId: null, pasta: repo.pasta })
    assert.equal((await lerRevisao(4242, DONO)).estado, 'sem-base')
    await marcarInicio(4242, DONO)
    escrever(repo.pasta, 'x.txt', 'y\n')
    const revisao = await lerRevisao(4242, DONO)
    assert.equal(revisao.estado, 'ok')
    assert.equal(revisao.mensagemSugerida, 'feat: atualiza x.txt')
  } finally {
    esquecerTarefaDaAba(4242)
    repo.apagar()
  }
})
