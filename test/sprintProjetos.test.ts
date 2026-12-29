import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { setTimeout as esperar } from 'node:timers/promises'
import { TODOS_OS_PROJETOS, type Card } from '../src/shared/api.ts'
import { abrirBanco, banco, fecharBanco } from '../src/main/banco.ts'
import { limitesPorConta, receberUso, registrarTerminalIa } from '../src/main/ia.ts'
import { adicionarProjeto, criarCard, listarCards, moverCard, removerProjeto } from '../src/main/kanban.ts'
import { lerMetricas, lerRecorte, novoSprint } from '../src/main/metricas.ts'
import { totalForjado, resumoEvolucao } from '../src/main/evolucao.ts'
import { posicaoNaColuna } from '../src/renderer/src/sprint.ts'

before(() => {
  abrirBanco(':memory:')
})
after(() => fecharBanco())

test('cada projeto tem o próprio sprint, e quem não tem usa o geral', async () => {
  const a = adicionarProjeto('C:/a').id
  await esperar(2)
  const b = adicionarProjeto('C:/b').id
  criarCard({ titulo: 'do A', projetoId: a, tamanho: 'G' }, 'voce')
  criarCard({ titulo: 'do B', projetoId: b, tamanho: 'P' }, 'voce')
  criarCard({ titulo: 'solto', tamanho: 'M' }, 'voce')

  novoSprint({ nome: 'Geral', duracaoDias: 14 }, TODOS_OS_PROJETOS)
  novoSprint({ nome: 'Só do A', duracaoDias: 7 }, a)

  assert.equal(lerMetricas(TODOS_OS_PROJETOS).sprint.nome, 'Geral')
  assert.equal(lerMetricas(null).sprint.nome, 'Geral')
  assert.equal(lerMetricas(a).sprint.nome, 'Só do A')
  assert.equal(lerMetricas(b).sprint.nome, 'Geral')
  assert.equal(lerMetricas(b).sprint.projetoId, null)

  // Recomeçar o geral no mesmo dia não encosta no sprint do A.
  novoSprint({ nome: 'Geral 2', duracaoDias: 14 }, null)
  assert.equal(lerMetricas(a).sprint.nome, 'Só do A')
  assert.equal(lerMetricas(b).sprint.nome, 'Geral 2')

  assert.deepEqual(lerMetricas(a).cards.map((c) => c.titulo), ['do A'])
  assert.deepEqual(lerMetricas(null).cards.map((c) => c.titulo), ['solto'])
  assert.equal(lerMetricas(TODOS_OS_PROJETOS).resumo.pontosTotal, 6)
  assert.throws(() => lerRecorte('p-nao-existe'))
  assert.throws(() => lerRecorte(undefined))

  // Projeto removido leva o sprint dele; os cards ficam, sem projeto.
  removerProjeto(a)
  assert.equal((banco().prepare('SELECT count(*) AS n FROM sprints').get() as { n: number }).n, 1)
  assert.equal(lerMetricas(null).cards.length, 2)
})

test('mover na lista filtrada respeita os cards escondidos dos outros projetos', async () => {
  await esperar(2)
  const p = adicionarProjeto('C:/ordem').id
  const novo = (titulo: string, projetoId: string | null): Card => criarCard({ titulo, projetoId, coluna: 'Em revisão' }, 'voce')
  const a1 = novo('a1', p)
  novo('x', null)
  const a2 = novo('a2', p)
  novo('y', null)
  const a3 = novo('a3', p)
  const mover = (card: Card, indice: number): string[] => {
    const coluna = listarCards('Em revisão')
    const vistos = coluna.filter((c) => c.projetoId === p)
    moverCard(card.id, 'Em revisão', posicaoNaColuna(coluna, vistos, card.id, indice), 'voce')
    return listarCards('Em revisão').map((c) => c.titulo)
  }
  assert.deepEqual(mover(a3, 0), ['a3', 'a1', 'x', 'a2', 'y'])
  assert.deepEqual(mover(a3, 1), ['a1', 'x', 'a3', 'a2', 'y'])
  assert.deepEqual(mover(a1, Number.MAX_SAFE_INTEGER), ['x', 'a3', 'a2', 'a1', 'y'])
  assert.equal(posicaoNaColuna(listarCards('Em revisão'), [], a2.id, 0), 4)
})

test('limites ficam guardados por conta, e leitura sem limites não apaga a anterior', () => {
  registrarTerminalIa(1, null, 'Padrão', null)
  receberUso(1, {
    rate_limits: { five_hour: { used_percentage: 41.6, resets_at: 1893456000 }, seven_day: { used_percentage: 12, resets_at: 1893456000 } }
  })
  receberUso(1, { cost: { total_cost_usd: 0 } })
  const [conta, ...resto] = limitesPorConta()
  assert.equal(resto.length, 0)
  assert.equal(conta.perfil, 'Padrão')
  assert.equal(conta.limite5h?.pct, 41.6)
  assert.equal(conta.limite7d?.renovaEm, '2030-01-01T00:00:00.000Z')
})

test('o XP do ranking é o mesmo da Evolução', () => {
  for (const tamanho of ['P', 'M', 'G'] as const) {
    const card = criarCard({ titulo: tamanho, tamanho }, 'voce')
    moverCard(card.id, 'Feito', 0, 'voce')
  }
  assert.deepEqual(totalForjado(), { xp: 95, cards: 3 })
  assert.equal(resumoEvolucao().xpTotal, 95)
})
