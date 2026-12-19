import { test } from 'node:test'
import assert from 'node:assert/strict'
import { unlinkSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { desfazerAspas, ladoALado, lerDiff } from '../src/shared/diff.ts'
import { mensagemSugerida, resumoDaRevisao, tipoDoCommit } from '../src/shared/revisao.ts'
import { arvoreAtual, diffEntre, fotografar } from '../src/main/checkpointsGit.ts'
import { commitar, escrever, repoTemporario } from './ajuda.ts'

test('lerDiff entende o diff real do git: criado, alterado, apagado, renomeado, binário e nomes com espaço', async () => {
  const repo = await repoTemporario()
  try {
    escrever(repo.pasta, 'a.txt', 'um\ndois\ntrês\n')
    escrever(repo.pasta, 'some.txt', 'vai embora\n')
    escrever(repo.pasta, 'velho nome.txt', 'linha 1\nlinha 2\nlinha 3\nlinha 4\nlinha 5\n')
    await commitar(repo.pasta, 'base')
    const base = await fotografar(repo.pasta, 'base')

    escrever(repo.pasta, 'a.txt', 'um\nDOIS\ntrês\nquatro\n')
    escrever(repo.pasta, 'pasta nova/ação.ts', 'export const x = 1\n')
    unlinkSync(join(repo.pasta, 'some.txt'))
    renameSync(join(repo.pasta, 'velho nome.txt'), join(repo.pasta, 'novo nome.txt'))
    writeFileSync(join(repo.pasta, 'img.bin'), Buffer.from([0, 1, 2, 3, 0, 255]))

    const texto = await diffEntre(repo.pasta, base.arvore, await arvoreAtual(repo.pasta))
    const arquivos = lerDiff(texto)
    const porCaminho = new Map(arquivos.map((a) => [a.caminho, a]))

    assert.deepEqual([...porCaminho.keys()].sort(), ['a.txt', 'img.bin', 'novo nome.txt', 'pasta nova/ação.ts', 'some.txt'])
    const a = porCaminho.get('a.txt')!
    assert.equal(a.estado, 'alterado')
    assert.equal(a.entrou, 2)
    assert.equal(a.saiu, 1)
    assert.deepEqual(
      a.trechos[0].linhas.map((l) => [l.tipo, l.texto, l.antes, l.depois]),
      [
        ['contexto', 'um', 1, 1],
        ['saiu', 'dois', 2, null],
        ['entrou', 'DOIS', null, 2],
        ['contexto', 'três', 3, 3],
        ['entrou', 'quatro', null, 4]
      ]
    )
    assert.equal(porCaminho.get('pasta nova/ação.ts')!.estado, 'criado')
    assert.equal(porCaminho.get('some.txt')!.estado, 'apagado')
    assert.equal(porCaminho.get('some.txt')!.saiu, 1)
    const renomeado = porCaminho.get('novo nome.txt')!
    assert.equal(renomeado.estado, 'renomeado')
    assert.equal(renomeado.caminhoAntes, 'velho nome.txt')
    const binario = porCaminho.get('img.bin')!
    assert.equal(binario.binario, true)
    assert.equal(binario.estado, 'criado')
  } finally {
    repo.apagar()
  }
})

test('desfazerAspas lê os escapes octais do git', () => {
  assert.equal(desfazerAspas('"a\\303\\247\\303\\243o.txt"'), 'ação.txt')
  assert.equal(desfazerAspas('"tab\\there"'), 'tab\there')
  assert.equal(desfazerAspas('sem-aspas.txt'), 'sem-aspas.txt')
})

test('ladoALado emparelha o que saiu com o que entrou', () => {
  const [arquivo] = lerDiff(
    ['diff --git a/x b/x', '--- a/x', '+++ b/x', '@@ -1,3 +1,3 @@', ' a', '-b', '-c', '+B', ' d'].join('\n')
  )
  const pares = ladoALado(arquivo.trechos[0])
  assert.deepEqual(
    pares.map((p) => [p.esquerda?.texto ?? null, p.direita?.texto ?? null]),
    [
      ['a', 'a'],
      ['b', 'B'],
      ['c', null],
      ['d', 'd']
    ]
  )
})

test('resumo e mensagem sugerida', () => {
  const arquivos = lerDiff(
    [
      'diff --git a/n.ts b/n.ts',
      'new file mode 100644',
      '--- /dev/null',
      '+++ b/n.ts',
      '@@ -0,0 +1,2 @@',
      '+a',
      '+b',
      'diff --git a/x.ts b/x.ts',
      '--- a/x.ts',
      '+++ b/x.ts',
      '@@ -1 +1 @@',
      '-y',
      '+z'
    ].join('\n')
  )
  assert.equal(resumoDaRevisao(arquivos), '2 arquivos: 1 criado, 1 alterado · +3 −1')
  assert.equal(resumoDaRevisao([]), 'Nada mudou desde o início da tarefa.')
  assert.equal(mensagemSugerida(arquivos, { id: 'CARD-7', titulo: 'Adiciona filtro por data.' }), 'feat: adiciona filtro por data (CARD-7)')
  assert.equal(mensagemSugerida(arquivos, { id: 'CARD-8', titulo: 'Corrige erro no login' }), 'fix: corrige erro no login (CARD-8)')
  assert.equal(mensagemSugerida([arquivos[0]], null), 'feat: cria n.ts')
  assert.equal(tipoDoCommit('qualquer', lerDiff('diff --git a/README.md b/README.md\n--- a/README.md\n+++ b/README.md\n@@ -1 +1 @@\n-a\n+b')), 'docs')
})
