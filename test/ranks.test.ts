import { test } from 'node:test'
import assert from 'node:assert/strict'
import { RANKS, desbloqueadas, proximoRank, rankDe, skinEfetiva, subiuDeRank } from '../src/shared/ranks.ts'

test('faixas de rank: em ordem, começando em 0', () => {
  assert.equal(RANKS[0].desde, 0)
  for (let i = 1; i < RANKS.length; i++) assert.ok(RANKS[i].desde > RANKS[i - 1].desde, `${RANKS[i].id} depois de ${RANKS[i - 1].id}`)
  assert.equal(new Set(RANKS.map((r) => r.id)).size, RANKS.length)
})

test('rank pelo XP, nas bordas das faixas', () => {
  assert.equal(rankDe(0).id, 'ferro')
  assert.equal(rankDe(249).id, 'ferro')
  assert.equal(rankDe(250).id, 'prata')
  assert.equal(rankDe(3000).id, 'esmeralda')
  assert.equal(rankDe(99999).id, 'esmeralda')
  assert.equal(rankDe(-5).id, 'ferro')
  assert.equal(rankDe(Number.NaN).id, 'ferro')
  assert.equal(proximoRank(800)?.id, 'diamante')
  assert.equal(proximoRank(5000), null)
  assert.deepEqual(desbloqueadas(800).map((r) => r.id), ['ferro', 'prata', 'ouro'])
})

test('skin escolhida só vale se já foi desbloqueada', () => {
  assert.equal(skinEfetiva('auto', 800), 'ouro')
  assert.equal(skinEfetiva('prata', 800), 'prata')
  assert.equal(skinEfetiva('esmeralda', 800), 'ouro', 'skin bloqueada cai no rank')
})

test('comemora só ao subir, e nunca na primeira vez', () => {
  assert.equal(subiuDeRank(null, 900), null)
  assert.equal(subiuDeRank('ferro', 100), null)
  assert.equal(subiuDeRank('ferro', 260)?.id, 'prata')
  assert.equal(subiuDeRank('prata', 1600)?.id, 'diamante', 'pulou o ouro: comemora o rank de agora')
  assert.equal(subiuDeRank('ouro', 300), null, 'descer não comemora')
})
