import { createHash } from 'node:crypto'
import {
  CRITERIOS,
  LIMITES_EVALS,
  estadoDasNotas,
  fecharNotas,
  gravarBlocoLicoes,
  lerBlocoLicoes,
  mascarar,
  recusaDaLicao,
  temFalhaCritica,
  valeAvaliar,
  type ConfigEvals,
  type EstadoEval,
  type EvalDetalhe,
  type EvalResumo,
  type Licao,
  type NotaCriterio,
  type ParecerHumano,
  type PassoEval,
  type TurnoEval
} from '../shared/evals'
import { banco } from './banco'
import { lerArquivoContexto, salvarContexto } from './contexto'
import { dadosDoTerminal } from './ia'
import { SISTEMA_AVALIAR, avaliarTurno, pararJuiz, validarLicao } from './juizEvals'
import { ErroKanban, agora, lerCard, mudancas, projetoPorId } from './kanban'
import { perfilPorId } from './perfis'
import { projetoDaAba } from './revisao'

/**
 * Evals: a cada resposta do Claude Code numa aba da Bigorna, os hooks montam o
 * turno (pedido, passos, resposta), um juiz separado dá as notas e, quando algo
 * falha, a lição validada entra no CLAUDE.md do projeto.
 */

/* ───────────── configuração ───────────── */

const PADRAO: ConfigEvals = { ligado: true, aprender: true, limitePorDia: 100 }

function lerValor(nome: string, padrao: number): number {
  const linha = banco().prepare('SELECT valor FROM contadores WHERE nome = ?').get(nome) as { valor: number } | undefined
  return linha?.valor ?? padrao
}

export function configEvals(): ConfigEvals {
  return {
    ligado: lerValor('evals-ligado', Number(PADRAO.ligado)) === 1,
    aprender: lerValor('evals-aprender', Number(PADRAO.aprender)) === 1,
    limitePorDia: lerValor('evals-limite', PADRAO.limitePorDia)
  }
}

export function configurarEvals(valor: unknown): ConfigEvals {
  const o = (typeof valor === 'object' && valor !== null ? valor : {}) as Record<string, unknown>
  const gravar = (nome: string, v: number): void => {
    banco().prepare('INSERT INTO contadores (nome, valor) VALUES (?, ?) ON CONFLICT(nome) DO UPDATE SET valor = excluded.valor').run(nome, v)
  }
  if (typeof o.ligado === 'boolean') gravar('evals-ligado', Number(o.ligado))
  if (typeof o.aprender === 'boolean') gravar('evals-aprender', Number(o.aprender))
  if (o.limitePorDia !== undefined) {
    const [min, max] = LIMITES_EVALS.porDia
    const n = o.limitePorDia
    if (typeof n !== 'number' || !Number.isInteger(n) || n < min || n > max) throw new ErroKanban(`O limite por dia vai de ${min} a ${max}`)
    gravar('evals-limite', n)
  }
  mudancas.emit('evals')
  return configEvals()
}

/* ───────────── montar o turno pelos hooks ───────────── */

interface Conversa {
  sessaoId: string
  pedido: string
  passos: PassoEval[]
  cortado: TurnoEval['cortado']
  modelo: string | null
  anteriores: TurnoEval['anteriores']
}

const conversas = new Map<number, Conversa>()

/** Mantém o começo e o fim: erro e resumo de teste costumam vir no fim. */
function encurtar(texto: string, max: number): string {
  if (texto.length <= max) return texto
  const fim = Math.floor(max / 3)
  return `${texto.slice(0, max - fim)}\n[… ${texto.length - max} caracteres cortados …]\n${texto.slice(-fim)}`
}

/** Só o que pode ser guardado passa pela máscara: o corte cai longe do começo e do fim que ficam. */
const limpar = (texto: string): string => mascarar(encurtar(texto, 60_000))

function emTexto(valor: unknown): string {
  if (typeof valor === 'string') return valor
  if (valor === undefined || valor === null) return ''
  if (typeof valor === 'object') {
    const o = valor as Record<string, unknown>
    if (typeof o.stdout === 'string') return [o.stdout, o.stderr].filter((p) => typeof p === 'string' && p).join('\n')
    // Read devolve { file: { content } }; Edit devolve o arquivo original inteiro, que não interessa.
    const arquivo = o.file as Record<string, unknown> | undefined
    if (typeof arquivo?.content === 'string') return arquivo.content
    if ('originalFile' in o || 'structuredPatch' in o) return 'arquivo gravado'
    if (Array.isArray(o.content)) return emTexto(o.content)
  }
  if (Array.isArray(valor) && valor.every((b) => typeof b === 'object' && b !== null && typeof (b as { text?: unknown }).text === 'string')) {
    return valor.map((b) => (b as { text: string }).text).join('\n')
  }
  return JSON.stringify(valor)
}

const ARQUIVO_DE_SEGREDO = /(^|[\\/\s"'])\.env(\.[\w-]+)?(?=$|[\s"'|;&])|\.(pem|pfx|p12|key)\b|id_(rsa|ed25519)|credentials/i

function passoDoHook(dados: Record<string, unknown>): { passo: PassoEval; cortou: boolean } {
  const entrada = limpar(emTexto(dados.tool_input))
  const alvo = typeof dados.tool_input === 'object' && dados.tool_input !== null ? (dados.tool_input as Record<string, unknown>) : {}
  const falhou = dados.hook_event_name === 'PostToolUseFailure'
  const secreto = [alvo.file_path, alvo.command, alvo.path].some((v) => typeof v === 'string' && ARQUIVO_DE_SEGREDO.test(v))
  const saida = secreto ? '[saída omitida: mexe com arquivo de segredos]' : limpar(emTexto(falhou ? dados.error : dados.tool_response))
  return {
    passo: {
      ferramenta: String(dados.tool_name ?? 'ferramenta').slice(0, 80),
      agente: typeof dados.agent_type === 'string' && dados.agent_id ? dados.agent_type.slice(0, 60) : null,
      entrada: encurtar(secreto && !alvo.command ? String(alvo.file_path ?? alvo.path) : entrada, LIMITES_EVALS.entrada),
      saida: encurtar(saida, LIMITES_EVALS.saida),
      falhou
    },
    cortou: secreto || entrada.length > LIMITES_EVALS.entrada || saida.length > LIMITES_EVALS.saida
  }
}

/** Tira passos do meio até caber: o começo dá o contexto e o fim sustenta a resposta. */
function caber(conversa: Conversa): void {
  const tamanho = (p: PassoEval): number => p.entrada.length + p.saida.length
  let total = conversa.passos.reduce((s, p) => s + tamanho(p), 0)
  while (conversa.passos.length > 1 && (conversa.passos.length > LIMITES_EVALS.passos || total > LIMITES_EVALS.total)) {
    const [fora] = conversa.passos.splice(Math.min(5, conversa.passos.length - 2), 1)
    total -= tamanho(fora)
    conversa.cortado = 'passos'
  }
}

export function receberHookEvals(terminalId: number, carga: unknown): void {
  try {
    const aba = dadosDoTerminal(terminalId)
    if (!aba || typeof carga !== 'object' || carga === null || !configEvals().ligado) return
    const turno = montarTurno(terminalId, carga as Record<string, unknown>)
    if (turno && valeAvaliar(turno)) enfileirar(turno, { projetoId: projetoDaAba(terminalId), ...aba })
  } catch (erro) {
    // O eval só observa: falha aqui nunca pode atrapalhar a sessão.
    console.error('Eval ignorado', erro)
  }
}

/** Junta os hooks de uma aba; devolve o turno inteiro quando a resposta termina. */
export function montarTurno(terminalId: number, dados: Record<string, unknown>): TurnoEval | null {
  const sessaoId = String(dados.session_id ?? '')
  let conversa = conversas.get(terminalId)
  if (!conversa || conversa.sessaoId !== sessaoId) {
    conversa = { sessaoId, pedido: '', passos: [], cortado: 'nao', modelo: null, anteriores: [] }
    conversas.set(terminalId, conversa)
  }
  if (typeof dados.model === 'string') conversa.modelo = dados.model.slice(0, 80)

  switch (dados.hook_event_name) {
    case 'UserPromptSubmit': {
      // Subagente em segundo plano que terminou: o Claude Code manda o laudo como
      // se fosse um pedido. É um passo do pedido que já estava aberto.
      if (/^\s*<(agent-message|task-notification)\b/.test(String(dados.prompt ?? ''))) {
        const laudo = limpar(String(dados.prompt))
        conversa.passos.push({ ferramenta: 'Retorno de subagente', agente: null, entrada: '', saida: encurtar(laudo, LIMITES_EVALS.saida), falhou: false })
        if (laudo.length > LIMITES_EVALS.saida && conversa.cortado === 'nao') conversa.cortado = 'saidas'
        conversa.pedido ||= conversa.anteriores.at(-1)?.pedido ?? ''
        return null
      }
      const pedido = encurtar(mascarar(String(dados.prompt ?? '')), LIMITES_EVALS.pedido)
      // Pedido mandado com a IA trabalhando soma ao mesmo turno.
      conversa.pedido = conversa.pedido ? encurtar(`${conversa.pedido}\n\n${pedido}`, LIMITES_EVALS.pedido) : pedido
      return null
    }
    case 'PostToolUse':
    case 'PostToolUseFailure': {
      const { passo, cortou } = passoDoHook(dados)
      conversa.passos.push(passo)
      if (cortou && conversa.cortado === 'nao') conversa.cortado = 'saidas'
      caber(conversa)
      return null
    }
    case 'Stop': {
      const resposta = encurtar(mascarar(String(dados.last_assistant_message ?? '')), LIMITES_EVALS.resposta)
      const turno: TurnoEval = {
        pedido: conversa.pedido,
        resposta,
        passos: conversa.passos,
        anteriores: conversa.anteriores,
        cortado: conversa.cortado,
        modelo: conversa.modelo
      }
      const anterior = { pedido: encurtar(conversa.pedido, 1500), resposta: encurtar(resposta, 3000) }
      conversas.set(terminalId, {
        ...conversa,
        pedido: '',
        passos: [],
        cortado: 'nao',
        anteriores: [...conversa.anteriores, anterior].slice(-LIMITES_EVALS.anteriores)
      })
      return turno
    }
    case 'SessionEnd':
      conversas.delete(terminalId)
      return null
    default:
      return null
  }
}

export function esquecerTurnos(terminalId: number): void {
  conversas.delete(terminalId)
}

/* ───────────── banco ───────────── */

interface LinhaEval {
  id: number
  projeto_id: string | null
  projeto: string | null
  card_id: string | null
  perfil_id: string | null
  estado: EstadoEval
  turno: string
  criterios: string
  resumo: string
  erro: string | null
  licao_id: number | null
  licao_nota: string | null
  custo_usd: number
  duracao_ms: number
  versoes: string
  humano: ParecerHumano | null
  criado_em: string
}

const SELECT_EVAL = 'SELECT e.*, p.nome AS projeto FROM evals e LEFT JOIN projetos p ON p.id = e.projeto_id'

function paraDetalhe(l: LinhaEval): EvalDetalhe {
  const turno = JSON.parse(l.turno) as TurnoEval
  const criterios = JSON.parse(l.criterios) as NotaCriterio[]
  return {
    id: l.id,
    projetoId: l.projeto_id,
    projeto: l.projeto,
    cardId: l.card_id,
    estado: l.estado,
    pedido: turno.pedido.replace(/\s+/g, ' ').trim().slice(0, 200),
    resumo: l.resumo,
    criterios,
    falhaCritica: temFalhaCritica(criterios),
    passos: turno.passos.length,
    licaoId: l.licao_id,
    custoUsd: l.custo_usd,
    duracaoMs: l.duracao_ms,
    humano: l.humano,
    criadoEm: l.criado_em,
    turno,
    erro: l.erro,
    licaoNota: l.licao_nota,
    versoes: JSON.parse(l.versoes) as EvalDetalhe['versoes']
  }
}

function linhaDoEval(id: unknown): LinhaEval | undefined {
  if (typeof id !== 'number' || !Number.isInteger(id)) throw new ErroKanban('Eval inválido')
  return banco().prepare(`${SELECT_EVAL} WHERE e.id = ?`).get(id) as unknown as LinhaEval | undefined
}

export function listarEvals(): EvalResumo[] {
  const linhas = banco().prepare(`${SELECT_EVAL} ORDER BY e.id DESC LIMIT ?`).all(LIMITES_EVALS.guardados) as unknown as LinhaEval[]
  return linhas.map((l) => {
    const { turno: _turno, erro: _erro, licaoNota: _nota, versoes: _versoes, ...resumo } = paraDetalhe(l)
    return resumo
  })
}

export function lerEval(id: unknown): EvalDetalhe | null {
  const linha = linhaDoEval(id)
  return linha ? paraDetalhe(linha) : null
}

export function revisarEval(id: unknown, parecer: unknown): void {
  if (parecer !== null && parecer !== 'aprovado' && parecer !== 'reprovado') throw new ErroKanban('Parecer inválido')
  if (!linhaDoEval(id)) throw new ErroKanban('Eval não encontrado')
  banco().prepare('UPDATE evals SET humano = ? WHERE id = ?').run(parecer, id as number)
  mudancas.emit('evals')
}

/* ───────────── fila ───────────── */

const fila: number[] = []
let trabalhando = false
let encerrado = false
let pastaNeutra = ''

export function iniciarEvals(pasta: string): void {
  pastaNeutra = pasta
  encerrado = false
  banco().prepare("UPDATE evals SET estado = 'erro', erro = 'O app fechou antes de o juiz terminar.' WHERE estado = 'avaliando'").run()
}

export function pararEvals(): void {
  encerrado = true
  fila.length = 0
  pararJuiz()
}

function avaliadosHoje(): number {
  const inicio = new Date()
  inicio.setHours(0, 0, 0, 0)
  return (banco().prepare('SELECT COUNT(*) AS n FROM evals WHERE criado_em >= ?').get(inicio.toISOString()) as { n: number }).n
}

function enfileirar(turno: TurnoEval, aba: { projetoId: string | null; cardId: string | null; perfilId: string | null }): void {
  if (avaliadosHoje() >= configEvals().limitePorDia) return
  const { lastInsertRowid } = banco()
    .prepare('INSERT INTO evals (projeto_id, card_id, perfil_id, estado, turno, criado_em) VALUES (?, ?, ?, ?, ?, ?)')
    .run(aba.projetoId, aba.cardId, aba.perfilId, 'avaliando', JSON.stringify(turno), agora())
  banco().prepare('DELETE FROM evals WHERE id <= (SELECT MAX(id) FROM evals) - ?').run(LIMITES_EVALS.guardados)
  chamarJuiz(Number(lastInsertRowid))
}

export function reavaliarEval(id: unknown): void {
  const linha = linhaDoEval(id)
  if (!linha) throw new ErroKanban('Eval não encontrado')
  if (linha.estado === 'avaliando') return
  banco().prepare("UPDATE evals SET estado = 'avaliando', erro = NULL WHERE id = ?").run(linha.id)
  chamarJuiz(linha.id)
}

function chamarJuiz(id: number): void {
  fila.push(id)
  mudancas.emit('evals')
  if (!trabalhando) void esvaziarFila()
}

/** Um por vez: o juiz usa a mesma conta da pessoa e não pode disputar com ela. */
async function esvaziarFila(): Promise<void> {
  trabalhando = true
  while (fila.length && !encerrado) {
    const id = fila.shift() as number
    try {
      await avaliar(id)
    } catch (erro) {
      if (encerrado) break
      banco()
        .prepare("UPDATE evals SET estado = 'erro', erro = ? WHERE id = ?")
        .run(erro instanceof Error ? erro.message.slice(0, 300) : 'Erro inesperado', id)
    }
    if (!encerrado) mudancas.emit('evals')
  }
  trabalhando = false
}

const resumoHash = (texto: string): string => createHash('sha256').update(texto).digest('hex').slice(0, 12)
const RUBRICA = resumoHash(SISTEMA_AVALIAR + JSON.stringify(CRITERIOS))

async function avaliar(id: number): Promise<void> {
  const linha = linhaDoEval(id)
  if (!linha) return
  const turno = JSON.parse(linha.turno) as TurnoEval
  const regras = linha.projeto_id ? regrasDoProjeto(linha.projeto_id) : ''
  const perfil = linha.perfil_id ? perfilPorId(linha.perfil_id) : null
  // Perfil removido: melhor não avaliar do que gastar a conta errada.
  if (linha.perfil_id && !perfil) throw new Error('O perfil de conta desta conversa foi removido')
  const contexto = { pastaNeutra, pastaPerfil: perfil?.pasta ?? null }
  const card = linha.card_id ? lerCard(linha.card_id)?.card : null
  const textoCard = card ? mascarar(`${card.id}: ${card.titulo}\n${card.descricao}\nCritérios:\n${card.criterios}`).slice(0, 6000) : ''

  const inicio = Date.now()
  const { dados, custoUsd, modelo } = await avaliarTurno(contexto, turno, regras, textoCard)
  if (encerrado) return
  const notas = fecharNotas(turno, dados.criterios, `${regras}\n${textoCard}`)
  const versoes = { juiz: modelo, rubrica: RUBRICA, regras: regras ? resumoHash(regras) : undefined, modelo: turno.modelo ?? undefined }
  banco()
    .prepare('UPDATE evals SET estado = ?, criterios = ?, resumo = ?, custo_usd = custo_usd + ?, duracao_ms = ?, versoes = ?, erro = NULL WHERE id = ?')
    .run(estadoDasNotas(notas), JSON.stringify(notas), String(dados.resumo ?? '').slice(0, 400), custoUsd, Date.now() - inicio, JSON.stringify(versoes), id)
  mudancas.emit('evals')

  const falhas = notas.filter((n) => n.veredito === 'falhou')
  const licao = mascarar(String(dados.licao ?? '').trim())
  if (!falhas.length || !licao || linha.licao_id !== null) return
  try {
    const { nota, licaoId, custo } = await aprender(linha.projeto_id, licao, falhas, regras, contexto)
    if (encerrado) return
    banco().prepare('UPDATE evals SET licao_nota = ?, licao_id = ?, custo_usd = custo_usd + ? WHERE id = ?').run(nota, licaoId, custo, id)
  } catch (erro) {
    if (encerrado) return
    // A nota já valeu; só a lição ficou de fora.
    const motivo = erro instanceof Error ? erro.message : 'erro inesperado'
    banco().prepare('UPDATE evals SET licao_nota = ? WHERE id = ?').run(`Lição não gravada: ${motivo}`.slice(0, 400), id)
  }
}

/* ───────────── lições ───────────── */

interface LinhaLicao {
  id: number
  projeto_id: string
  projeto: string
  criterio: string
  texto: string
  estado: Licao['estado']
  reincidencias: number
  criado_em: string
}

export function listarLicoes(projetoId?: string): Licao[] {
  const linhas = banco()
    .prepare('SELECT l.*, p.nome AS projeto FROM licoes l JOIN projetos p ON p.id = l.projeto_id WHERE ? IS NULL OR l.projeto_id = ? ORDER BY l.id DESC')
    .all(projetoId ?? null, projetoId ?? null) as unknown as LinhaLicao[]
  return linhas.map((l) => ({
    id: l.id,
    projetoId: l.projeto_id,
    projeto: l.projeto,
    criterio: l.criterio,
    texto: l.texto,
    estado: l.estado,
    reincidencias: l.reincidencias,
    criadoEm: l.criado_em
  }))
}

/** O CLAUDE.md que o projeto já usa; sem nenhum, o da raiz. */
function arquivoDeRegras(projetoId: string): { caminho: 'CLAUDE.md' | '.claude/CLAUDE.md'; conteudo: string } {
  for (const caminho of ['CLAUDE.md', '.claude/CLAUDE.md'] as const) {
    const lido = lerArquivoContexto(projetoId, caminho)
    if (lido.existe) return { caminho, conteudo: lido.conteudo }
  }
  return { caminho: 'CLAUDE.md', conteudo: '' }
}

function regrasDoProjeto(projetoId: string): string {
  try {
    return mascarar(arquivoDeRegras(projetoId).conteudo).slice(0, 24_000)
  } catch {
    return ''
  }
}

/** Reescreve o bloco com as lições ativas e mantém as linhas que não são daqui (de um colega, pelo git). */
export function escreverLicoes(projetoId: string): void {
  const { caminho, conteudo } = arquivoDeRegras(projetoId)
  const todas = listarLicoes(projetoId).reverse()
  const conhecidas = new Set(todas.map((l) => l.texto))
  const deFora = (lerBlocoLicoes(conteudo) ?? []).filter((texto) => !conhecidas.has(texto))
  const novo = gravarBlocoLicoes(conteudo, [...deFora, ...todas.filter((l) => l.estado === 'ativa').map((l) => l.texto)])
  if (novo !== conteudo) salvarContexto(projetoId, caminho, novo)
}

function mudarLicao(id: number, estado: Licao['estado']): void {
  banco().prepare('UPDATE licoes SET estado = ? WHERE id = ?').run(estado, id)
}

/** Grava a lição e, se passou do teto, aposenta a mais antiga entre as que menos voltaram. */
export function incrementarLicao(projetoId: string, criterio: string, texto: string): { id: number; aposentada: string | null } {
  const { lastInsertRowid } = banco()
    .prepare("INSERT INTO licoes (projeto_id, criterio, texto, estado, criado_em) VALUES (?, ?, ?, 'ativa', ?)")
    .run(projetoId, criterio, texto, agora())
  const id = Number(lastInsertRowid)
  const outras = listarLicoes(projetoId).filter((l) => l.estado === 'ativa' && l.id !== id)
  const sai = outras.length >= LIMITES_EVALS.licoesAtivas ? outras.sort((a, b) => a.reincidencias - b.reincidencias || a.id - b.id)[0] : null
  if (sai) mudarLicao(sai.id, 'aposentada')
  try {
    escreverLicoes(projetoId)
  } catch (erro) {
    // Sem o arquivo, a lição não existe: o painel não pode dizer que ela vale.
    banco().prepare('DELETE FROM licoes WHERE id = ?').run(id)
    if (sai) mudarLicao(sai.id, 'ativa')
    throw erro
  }
  return { id, aposentada: sai?.texto ?? null }
}

export function removerLicao(id: unknown): void {
  const licao = listarLicoes().find((l) => l.id === id)
  if (!licao) throw new ErroKanban('Lição não encontrada')
  mudarLicao(licao.id, 'removida')
  try {
    escreverLicoes(licao.projetoId)
  } catch (erro) {
    mudarLicao(licao.id, licao.estado)
    throw erro
  }
  mudancas.emit('evals')
}

async function aprender(
  projetoId: string | null,
  licao: string,
  falhas: NotaCriterio[],
  regras: string,
  contexto: { pastaNeutra: string; pastaPerfil: string | null }
): Promise<{ nota: string; licaoId: number | null; custo: number }> {
  const fora = (nota: string, custo = 0): { nota: string; licaoId: null; custo: number } => ({ nota: `${nota} Proposta: ${licao}`.slice(0, 600), licaoId: null, custo })
  if (!projetoId || !projetoPorId(projetoId)) return fora('Sem projeto nesta aba, então não há CLAUDE.md para aprender.')
  if (!configEvals().aprender) return fora('O aprendizado automático está desligado.')
  const recusa = recusaDaLicao(licao)
  if (recusa) return fora(recusa)

  // As removidas também vão: o que a pessoa tirou não volta com outras palavras.
  const existentes = listarLicoes(projetoId).filter((l) => l.estado !== 'aposentada').slice(0, 60)
  const { dados, custoUsd } = await validarLicao(contexto, licao, falhas, existentes, regras)
  if (encerrado) return fora('O app fechou.', custoUsd)
  const motivo = String(dados.motivo ?? '').slice(0, 300)
  if (dados.decisao === 'repetida') {
    const igual = existentes.find((l) => l.id === dados.licao_id)
    if (!igual) return fora(`O validador disse que já existe, mas não apontou qual. ${motivo}`, custoUsd)
    if (igual.estado === 'removida') return fora('Você já tirou esta lição, então ela não volta.', custoUsd)
    banco().prepare('UPDATE licoes SET reincidencias = reincidencias + 1 WHERE id = ?').run(igual.id)
    return { nota: `Erro repetido: a lição já existia e não bastou. ${motivo}`, licaoId: igual.id, custo: custoUsd }
  }
  if (dados.decisao !== 'aprovada') return fora(`O validador recusou: ${motivo}`, custoUsd)
  const { id, aposentada } = incrementarLicao(projetoId, falhas[0].id, licao)
  return { nota: `Lição incrementada no CLAUDE.md. ${motivo}${aposentada ? ` Saiu para dar lugar: ${aposentada}` : ''}`, licaoId: id, custo: custoUsd }
}
