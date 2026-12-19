import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { estaNoPeriodo, pascoa, problemasDeContraste, temaAtivo, validarTema, type TemaVisual } from '../src/shared/temas.ts'

const PASTA = join(import.meta.dirname, '..', 'src', 'renderer', 'src', 'temas')

/** Tokens do tema escuro (o bloco :root de tokens.css), base de todos os temas. */
function tokensDoEscuro(): Record<string, string> {
  const css = readFileSync(join(import.meta.dirname, '..', 'src', 'renderer', 'src', 'styles', 'tokens.css'), 'utf8')
  const bloco = css.slice(css.indexOf(':root {'), css.indexOf('}', css.indexOf(':root {')))
  return Object.fromEntries([...bloco.matchAll(/(--[a-z0-9-]+):\s*([^;]+);/gi)].map((m) => [m[1], m[2].trim()]))
}

function temas(): TemaVisual[] {
  return readdirSync(PASTA)
    .filter((f) => f.endsWith('.json'))
    .map((arquivo) => {
      const lido = validarTema(JSON.parse(readFileSync(join(PASTA, arquivo), 'utf8')))
      assert.ok('tema' in lido, `${arquivo}: ${'erros' in lido ? lido.erros.join('; ') : ''}`)
      assert.equal(`${lido.tema.id}.json`, arquivo, 'o nome do arquivo é o id do tema')
      return lido.tema
    })
}

test('todo tema da pasta tem formato válido, e há os sete pedidos', () => {
  const ids = temas().map((t) => t.id).sort()
  assert.deepEqual(ids, ['ano-novo', 'halloween', 'lava', 'namorados', 'natal', 'padrao', 'pascoa'])
})

test('todo tema passa no contraste (texto, brasa e as 16 cores do terminal)', () => {
  const base = tokensDoEscuro()
  assert.deepEqual(problemasDeContraste(base), [], 'o próprio tema escuro é a régua')
  for (const tema of temas()) {
    const problemas = problemasDeContraste({ ...base, ...tema.cores })
    assert.deepEqual(problemas, [], `tema ${tema.id}`)
  }
})

test('validação recusa o que não é cor e explica', () => {
  const ruim = validarTema({
    id: 'Meu Tema',
    nome: 'x',
    descricao: 'x',
    autor: 'x',
    ambiente: 'chuva',
    periodo: { tipo: 'fixo', inicio: '13-01', fim: '12-31' },
    cores: { '--espaco-2': '#000000', '--cor-fundo': 'url(javascript:alert(1))' }
  })
  assert.ok('erros' in ruim)
  const texto = ruim.erros.join('\n')
  for (const trecho of ['"id"', '"ambiente"', '"periodo"', '--espaco-2', '--cor-fundo']) assert.match(texto, new RegExp(trecho))
})

const dia = (a: number, m: number, d: number): Date => new Date(a, m - 1, d, 12)

test('Páscoa pelo algoritmo, conferida com datas conhecidas', () => {
  const conhecidas: [number, number, number][] = [
    [2024, 3, 31],
    [2025, 4, 20],
    [2026, 4, 5],
    [2027, 3, 28],
    [2038, 4, 25],
    [2285, 3, 22]
  ]
  for (const [a, m, d] of conhecidas) assert.equal(pascoa(a).toDateString(), dia(a, m, d).toDateString(), String(a))
})

test('janelas das datas, inclusive a virada do ano', () => {
  const porId = new Map(temas().map((t) => [t.id, t]))
  const dentro = (id: string, data: Date): boolean => estaNoPeriodo(porId.get(id)!.periodo!, data)
  assert.ok(dentro('natal', dia(2026, 12, 1)) && dentro('natal', dia(2026, 12, 26)))
  assert.ok(!dentro('natal', dia(2026, 11, 30)) && !dentro('natal', dia(2026, 12, 27)))
  assert.ok(dentro('ano-novo', dia(2026, 12, 31)) && dentro('ano-novo', dia(2027, 1, 6)))
  assert.ok(!dentro('ano-novo', dia(2027, 1, 7)) && !dentro('ano-novo', dia(2026, 12, 26)))
  assert.ok(dentro('halloween', dia(2026, 10, 31)) && !dentro('halloween', dia(2026, 11, 2)))
  assert.ok(dentro('namorados', dia(2026, 6, 12)) && !dentro('namorados', dia(2026, 6, 14)))
  // Páscoa 2026: 5/4. Domingo de Ramos (29/3) até a segunda (6/4).
  assert.ok(dentro('pascoa', dia(2026, 3, 29)) && dentro('pascoa', dia(2026, 4, 6)))
  assert.ok(!dentro('pascoa', dia(2026, 3, 28)) && !dentro('pascoa', dia(2026, 4, 7)))
})

test('tema ativo: fixo vence, automático segue a data, desligado fica no padrão', () => {
  const lista = temas()
  const natal = dia(2026, 12, 19)
  assert.equal(temaAtivo(lista, { automaticos: true, fixo: 'padrao' }, natal)?.id, 'natal')
  assert.equal(temaAtivo(lista, { automaticos: false, fixo: 'padrao' }, natal), null)
  assert.equal(temaAtivo(lista, { automaticos: true, fixo: 'lava' }, natal)?.id, 'lava')
  assert.equal(temaAtivo(lista, { automaticos: true, fixo: 'sumiu' }, natal)?.id, 'natal', 'fixo que não existe mais cai no automático')
  assert.equal(temaAtivo(lista, { automaticos: true, fixo: 'padrao' }, dia(2026, 8, 10)), null)
})
