import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  CONFIG_AVISOS_PADRAO,
  deveAvisar,
  encurtar,
  juntarAvisos,
  motivoDoErro,
  motivoDoNotification,
  textoDoAviso,
  type Aviso,
  type ContextoAvisos
} from '../src/shared/notificacoes.ts'
import { LADO_CONTADOR, desenharContador, textoDoContador } from '../src/main/contador.ts'

const aviso = (parcial: Partial<Aviso>): Aviso => ({
  tipo: 'terminou',
  motivo: 'pronta',
  terminalId: 3,
  cardId: 'CARD-1',
  cardTitulo: 'Arrumar o login',
  projeto: 'loja',
  ...parcial
})

const fora: ContextoAvisos = { janelaEmFoco: false, terminalVisivel: null, modoFoco: false, agora: 1_000_000 }

test('só os avisos que deixam o trabalho parado viram "esperando"', () => {
  assert.equal(motivoDoNotification('permission_prompt'), 'permissao')
  assert.equal(motivoDoNotification('elicitation_dialog'), 'pergunta')
  assert.equal(motivoDoNotification('agent_needs_input'), 'pergunta')
  assert.equal(motivoDoNotification('quota_auto_resume_stale'), 'limite-voltou')
  for (const outro of ['idle_prompt', 'auth_success', 'plugin_notification', undefined, 42]) assert.equal(motivoDoNotification(outro), null)
  assert.equal(motivoDoErro('rate_limit'), 'limite')
  assert.equal(motivoDoErro('oauth_org_not_allowed'), 'login')
  assert.equal(motivoDoErro('algo-novo'), 'desconhecido')
})

test('com a Bigorna fora de foco, avisa', () => {
  assert.equal(deveAvisar(aviso({}), CONFIG_AVISOS_PADRAO, fora), true)
})

test('com a Bigorna na frente, avisa só se o terminal da tarefa não está na tela', () => {
  const naFrente = { ...fora, janelaEmFoco: true }
  assert.equal(deveAvisar(aviso({}), CONFIG_AVISOS_PADRAO, { ...naFrente, terminalVisivel: 3 }), false)
  assert.equal(deveAvisar(aviso({}), CONFIG_AVISOS_PADRAO, { ...naFrente, terminalVisivel: 7 }), true)
  assert.equal(deveAvisar(aviso({}), CONFIG_AVISOS_PADRAO, { ...naFrente, terminalVisivel: null }), true)
  assert.equal(deveAvisar(aviso({ tipo: 'card', motivo: 'movido', terminalId: null }), CONFIG_AVISOS_PADRAO, naFrente), false)
})

test('tipo desligado, silenciar e modo foco calam o aviso', () => {
  const semTerminou = { ...CONFIG_AVISOS_PADRAO, tipos: { ...CONFIG_AVISOS_PADRAO.tipos, terminou: false } }
  assert.equal(deveAvisar(aviso({}), semTerminou, fora), false)
  assert.equal(deveAvisar(aviso({ tipo: 'esperando', motivo: 'permissao' }), semTerminou, fora), true)
  assert.equal(deveAvisar(aviso({}), { ...CONFIG_AVISOS_PADRAO, silenciadoAte: fora.agora + 1 }, fora), false)
  assert.equal(deveAvisar(aviso({}), { ...CONFIG_AVISOS_PADRAO, silenciadoAte: fora.agora - 1 }, fora), true, 'silêncio vencido')
  assert.equal(deveAvisar(aviso({}), CONFIG_AVISOS_PADRAO, { ...fora, modoFoco: true }), false)
  assert.equal(deveAvisar(aviso({}), { ...CONFIG_AVISOS_PADRAO, silenciarNoFoco: false }, { ...fora, modoFoco: true }), true)
  assert.equal(deveAvisar(aviso({}), { ...CONFIG_AVISOS_PADRAO, nativo: false, flutuante: false }, fora), false)
})

test('texto: frase fixa, título do card numa linha curta e o projeto', () => {
  assert.deepEqual(textoDoAviso(aviso({ tipo: 'esperando', motivo: 'permissao' })), {
    titulo: 'A IA precisa de você',
    linha: 'Pediu permissão para continuar: Arrumar o login',
    projeto: 'loja'
  })
  assert.equal(textoDoAviso(aviso({ tipo: 'card', motivo: 'movido', coluna: 'Feito' })).linha, 'Arrumar o login foi forjado')
  assert.equal(textoDoAviso(aviso({ tipo: 'card', motivo: 'movido', coluna: 'Em revisão' })).linha, 'Arrumar o login foi para Em revisão')
  assert.equal(textoDoAviso(aviso({ tipo: 'erro', motivo: 'terminal-fechou', codigo: 1, cardTitulo: null })).linha, 'O terminal fechou com código 1')
  assert.equal(textoDoAviso(aviso({ projeto: null })).projeto, null)
  const longo = textoDoAviso(aviso({ cardTitulo: 'linha 1\nlinha 2 ' + 'x'.repeat(200) })).linha
  assert.ok(!longo.includes('\n') && longo.endsWith('…') && longo.length < 100, longo)
  assert.equal(encurtar('  a \n\n b  ', 10), 'a b')
})

test('avisos juntos viram um só, com o mais importante na frente', () => {
  const tres = [aviso({ terminalId: 1 }), aviso({ terminalId: 2 }), aviso({ terminalId: 4 })]
  const iguais = juntarAvisos(tres)
  assert.equal(iguais.texto.linha, '3 tarefas prontas')
  assert.equal(iguais.texto.projeto, 'loja')
  const misturados = juntarAvisos([aviso({}), aviso({ tipo: 'esperando', motivo: 'permissao', terminalId: 9, projeto: 'site' })])
  assert.equal(misturados.principal.terminalId, 9, 'esperando vem antes de pronta')
  assert.equal(misturados.texto.titulo, '2 avisos da Bigorna')
  assert.equal(misturados.texto.linha, '1 esperando você, 1 tarefa pronta')
  assert.equal(misturados.texto.projeto, '2 projetos')
  assert.equal(juntarAvisos([aviso({})]).texto.linha, 'A IA terminou de responder: Arrumar o login')
})

test('contador da barra de tarefas: 1 a 9, depois 9+, e nada com zero', () => {
  assert.equal(textoDoContador(0), '')
  assert.equal(textoDoContador(4), '4')
  assert.equal(textoDoContador(12), '9+')
  assert.equal(desenharContador(0), null)
  const bitmap = desenharContador(3)
  assert.ok(bitmap)
  assert.equal(bitmap.length, LADO_CONTADOR * LADO_CONTADOR * 4)
  // Centro aceso (dígito escuro ou fundo de brasa), canto transparente.
  assert.equal(bitmap[3], 0, 'canto sem tinta')
  const centro = ((LADO_CONTADOR / 2) * LADO_CONTADOR + LADO_CONTADOR / 2) * 4
  assert.equal(bitmap[centro + 3], 255)
  assert.notDeepEqual(desenharContador(3), desenharContador(8))
})

test('configuração do renderer: campo estranho volta ao padrão', async () => {
  const { lerConfigAvisos } = await import('../src/shared/notificacoes.ts')
  const { aceitaPeloEstado } = await import('../src/main/naoPerturbe.ts')
  assert.deepEqual(lerConfigAvisos(null), CONFIG_AVISOS_PADRAO)
  const lido = lerConfigAvisos({ tipos: { card: false, erro: 'sim' }, som: true, silenciadoAte: -5, extra: 1 })
  assert.equal(lido.tipos.card, false)
  assert.equal(lido.tipos.erro, true)
  assert.equal(lido.som, true)
  assert.equal(lido.silenciadoAte, 0)
  assert.ok(!('extra' in lido))
  // SHQueryUserNotificationState: 5 aceita; tela cheia (3), apresentação (4) e horário silencioso (6) calam.
  assert.equal(aceitaPeloEstado('5\r\n'), true)
  for (const calado of ['2', '3', '4', '6', '7']) assert.equal(aceitaPeloEstado(calado), false)
  assert.equal(aceitaPeloEstado(''), true, 'sem resposta, avisa')
})

test('canais do preload do pop-up batem com os do main', async () => {
  const { IPC } = await import('../src/shared/api.ts')
  const fonte = (await import('node:fs')).readFileSync(new URL('../src/preload/aviso.ts', import.meta.url), 'utf8')
  assert.match(fonte, new RegExp(`CANAL_MOSTRAR = '${IPC.avisoMostrar}'`))
  assert.match(fonte, new RegExp(`CANAL_AGIR = '${IPC.avisoAgir}'`))
  assert.doesNotMatch(fonte, /import \{[^}]*\bIPC\b/, 'só tipos de shared/api')
})

test('identidade no Windows: ID próprio no dev e nome e ícone da Bigorna', async () => {
  const { ID_APP, comandosDeRegistro, idDoApp, nomeDoApp } = await import('../src/shared/identidade.ts')
  assert.equal(idDoApp(true), ID_APP)
  assert.notEqual(idDoApp(false), ID_APP, 'o dev não pode dividir o ID com o instalado')
  assert.equal(nomeDoApp(true), 'Bigorna')
  assert.doesNotMatch(nomeDoApp(false), /electron/i)
  const comandos = comandosDeRegistro(ID_APP, 'Bigorna', 'C:\\Program Files\\Bigorna\\resources\\icon.png')
  assert.deepEqual(comandos[0], ['add', 'HKCU\\Software\\Classes\\AppUserModelId\\dev.bigorna.app', '/v', 'DisplayName', '/t', 'REG_SZ', '/d', 'Bigorna', '/f'])
  assert.equal(comandos[1][3], 'IconUri')
  assert.equal(comandosDeRegistro(ID_APP, 'Bigorna', null).length, 1, 'sem ícone, só o nome')
})
