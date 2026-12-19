import { randomUUID } from 'node:crypto'
import { LIMITES_PROMPT, motivoDoAtalho, normalizarAtalho, normalizarTags, type NovoPrompt, type Prompt } from '../shared/prompts'
import { banco, transacao } from './banco'
import { ErroKanban, agora, mudancas, projetoPorId, texto } from './kanban'
import { PROMPTS_INICIAIS } from './promptsIniciais'

/**
 * Biblioteca de prompts: globais (projeto_id nulo) e por projeto. Um atalho
 * vale uma vez por contexto: um prompt de projeto não pode repetir o atalho
 * de um global, senão a mesma tecla mandaria textos diferentes sem aviso.
 */

const avisar = (): boolean => mudancas.emit('prompts')
const MARCA_INICIAIS = 'prompts_iniciais'

interface LinhaPrompt {
  id: string
  projeto_id: string | null
  nome: string
  descricao: string
  atalho: string
  tags: string
  texto: string
  inicial: number
  atualizado_em: string
}

function paraPrompt(l: LinhaPrompt): Prompt {
  let tags: string[] = []
  try {
    const lidas: unknown = JSON.parse(l.tags)
    if (Array.isArray(lidas)) tags = normalizarTags(lidas)
  } catch {
    // Tag corrompida não derruba a lista; o prompt continua usável.
  }
  return {
    id: l.id,
    projetoId: l.projeto_id,
    nome: l.nome,
    descricao: l.descricao,
    atalho: l.atalho,
    tags,
    texto: l.texto,
    inicial: l.inicial === 1,
    atualizadoEm: l.atualizado_em
  }
}

function projetoDoPedido(valor: unknown): string | null {
  if (valor === null || valor === undefined) return null
  if (typeof valor !== 'string' || !projetoPorId(valor)) throw new ErroKanban('Projeto não encontrado')
  return valor
}

function validar(entrada: unknown): NovoPrompt {
  if (!entrada || typeof entrada !== 'object') throw new ErroKanban('Prompt inválido')
  const e = entrada as Record<string, unknown>
  const atalhoBruto = texto(e.atalho, 'Atalho', 40)
  const atalho = normalizarAtalho(atalhoBruto)
  if (atalho === null) throw new ErroKanban(motivoDoAtalho(atalhoBruto) ?? 'Atalho inválido')
  if (e.tags !== undefined && !Array.isArray(e.tags)) throw new ErroKanban('Tags precisam ser uma lista')
  return {
    projetoId: projetoDoPedido(e.projetoId),
    nome: texto(e.nome, 'Nome', LIMITES_PROMPT.nome, true),
    descricao: texto(e.descricao, 'Descrição', LIMITES_PROMPT.descricao),
    atalho,
    tags: normalizarTags((e.tags as unknown[] | undefined) ?? []),
    texto: texto(e.texto, 'Texto', LIMITES_PROMPT.texto, true)
  }
}

/** Quem já usa o atalho no mesmo contexto (global conflita com todos; de projeto, com globais e o mesmo projeto). */
function donoDoAtalho(atalho: string, projetoId: string | null, ignorar: string | null): LinhaPrompt | null {
  if (!atalho) return null
  const linha = banco()
    .prepare(
      `SELECT * FROM prompts WHERE atalho = ? AND id IS NOT ?
         AND (? IS NULL OR projeto_id IS NULL OR projeto_id = ?) LIMIT 1`
    )
    .get(atalho, ignorar, projetoId, projetoId) as LinhaPrompt | undefined
  return linha ?? null
}

function conferirAtalho(novo: NovoPrompt, ignorar: string | null): void {
  const dono = donoDoAtalho(novo.atalho, novo.projetoId, ignorar)
  if (dono) throw new ErroKanban(`${novo.atalho} já é o atalho de "${dono.nome}"`)
}

/** Globais e os do projeto (os do projeto primeiro). Sem projeto, só os globais. */
export function listarPrompts(projetoId: unknown): Prompt[] {
  const projeto = projetoId === null || projetoId === undefined ? null : typeof projetoId === 'string' ? projetoId : ''
  const linhas = banco()
    .prepare(
      `SELECT * FROM prompts WHERE projeto_id IS NULL OR projeto_id = ?
       ORDER BY projeto_id IS NULL, nome COLLATE NOCASE`
    )
    .all(projeto) as unknown as LinhaPrompt[]
  return linhas.map(paraPrompt)
}

function inserir(novo: NovoPrompt, inicial: boolean): Prompt {
  const id = randomUUID()
  const quando = agora()
  banco()
    .prepare(
      `INSERT INTO prompts (id, projeto_id, nome, descricao, atalho, tags, texto, inicial, criado_em, atualizado_em)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(id, novo.projetoId, novo.nome, novo.descricao, novo.atalho, JSON.stringify(novo.tags), novo.texto, inicial ? 1 : 0, quando, quando)
  return paraPrompt(banco().prepare('SELECT * FROM prompts WHERE id = ?').get(id) as unknown as LinhaPrompt)
}

export function criarPrompt(entrada: unknown): Prompt {
  const novo = validar(entrada)
  conferirAtalho(novo, null)
  const criado = inserir(novo, false)
  avisar()
  return criado
}

export function editarPrompt(id: unknown, entrada: unknown): Prompt {
  if (typeof id !== 'string') throw new ErroKanban('Prompt inválido')
  if (!banco().prepare('SELECT 1 FROM prompts WHERE id = ?').get(id)) throw new ErroKanban('Prompt não encontrado')
  const novo = validar(entrada)
  conferirAtalho(novo, id)
  banco()
    .prepare(
      `UPDATE prompts SET projeto_id = ?, nome = ?, descricao = ?, atalho = ?, tags = ?, texto = ?, atualizado_em = ? WHERE id = ?`
    )
    .run(novo.projetoId, novo.nome, novo.descricao, novo.atalho, JSON.stringify(novo.tags), novo.texto, agora(), id)
  avisar()
  return paraPrompt(banco().prepare('SELECT * FROM prompts WHERE id = ?').get(id) as unknown as LinhaPrompt)
}

export function removerPrompt(id: unknown): void {
  if (typeof id !== 'string') throw new ErroKanban('Prompt inválido')
  banco().prepare('DELETE FROM prompts WHERE id = ?').run(id)
  avisar()
}

export function promptsPorId(ids: unknown): Prompt[] {
  if (!Array.isArray(ids) || ids.length > LIMITES_PROMPT.importar || ids.some((i) => typeof i !== 'string')) {
    throw new ErroKanban('Lista de prompts inválida')
  }
  const consulta = banco().prepare('SELECT * FROM prompts WHERE id = ?')
  return (ids as string[]).flatMap((id) => {
    const linha = consulta.get(id) as LinhaPrompt | undefined
    return linha ? [paraPrompt(linha)] : []
  })
}

/**
 * Entra o que veio do arquivo (já lido por `lerArquivoPrompts`). Prompt igual
 * (mesmo nome e texto no mesmo escopo) é pulado; atalho que já tem dono fica vazio.
 */
export function importarPrompts(lidos: Omit<NovoPrompt, 'projetoId'>[], projetoId: unknown): { importados: number; repetidos: number; semAtalho: number } {
  const projeto = projetoDoPedido(projetoId)
  const igual = banco().prepare('SELECT 1 FROM prompts WHERE projeto_id IS ? AND nome = ? AND texto = ?')
  const resultado = transacao(() => {
    let importados = 0
    let repetidos = 0
    let semAtalho = 0
    for (const lido of lidos) {
      if (igual.get(projeto, lido.nome, lido.texto)) {
        repetidos++
        continue
      }
      const novo: NovoPrompt = { ...lido, projetoId: projeto }
      if (novo.atalho && donoDoAtalho(novo.atalho, projeto, null)) {
        novo.atalho = ''
        semAtalho++
      }
      inserir(novo, false)
      importados++
    }
    return { importados, repetidos, semAtalho }
  })
  if (resultado.importados) avisar()
  return resultado
}

/** Põe de volta os prompts do pacote inicial que não estão mais na biblioteca global. */
export function restaurarIniciais(): number {
  const n = transacao(porIniciaisQueFaltam)
  if (n) avisar()
  return n
}

function porIniciaisQueFaltam(): number {
  const existe = banco().prepare('SELECT 1 FROM prompts WHERE projeto_id IS NULL AND nome = ?')
  let postos = 0
  for (const inicial of PROMPTS_INICIAIS) {
    if (existe.get(inicial.nome)) continue
    const novo: NovoPrompt = { ...inicial, projetoId: null }
    if (donoDoAtalho(novo.atalho, null, null)) novo.atalho = ''
    inserir(novo, true)
    postos++
  }
  return postos
}

/** Uma vez por banco (bancos antigos também ganham o pacote). Depois disso, apagar um inicial é para sempre. */
export function semearPromptsIniciais(): void {
  const marca = banco().prepare('SELECT valor FROM contadores WHERE nome = ?').get(MARCA_INICIAIS)
  if (marca) return
  transacao(() => {
    porIniciaisQueFaltam()
    banco().prepare('INSERT INTO contadores (nome, valor) VALUES (?, 1)').run(MARCA_INICIAIS)
  })
}
