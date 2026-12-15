import { mkdirSync } from 'node:fs'
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'
import { LIMITE_NOME_PERFIL, PERFIL_PADRAO, type PerfilConta } from '../shared/api'
import { banco } from './banco'
import { ErroKanban, agora, mudancas, texto } from './kanban'

/**
 * Perfis de conta do Claude Code. Cada um é só um nome e uma pasta usada como
 * CLAUDE_CONFIG_DIR. O login acontece dentro do Claude Code (/login) e fica
 * nessa pasta: a Bigorna nunca lê, copia nem apaga o que há nela.
 */

const avisarPerfis = (): boolean => mudancas.emit('perfis')

interface LinhaPerfil {
  id: string
  nome: string
  pasta: string
}

const paraPerfil = (l: LinhaPerfil): PerfilConta => ({ id: l.id, nome: l.nome, pasta: l.pasta })

export function listarPerfis(): PerfilConta[] {
  return (banco().prepare('SELECT id, nome, pasta FROM perfis ORDER BY criado_em').all() as unknown as LinhaPerfil[]).map(paraPerfil)
}

export function perfilPorId(id: unknown): PerfilConta | null {
  if (typeof id !== 'string') return null
  const linha = banco().prepare('SELECT id, nome, pasta FROM perfis WHERE id = ?').get(id) as LinhaPerfil | undefined
  return linha ? paraPerfil(linha) : null
}

/** "Trabalho Finx" → "trabalho-finx", para a pasta ~/.claude-trabalho-finx. */
function slug(nome: string): string {
  return nome
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
}

export function pastaPadraoDoPerfil(nome: string): string {
  const base = slug(nome)
  if (!base) throw new ErroKanban('Use letras ou números no nome do perfil')
  return join(homedir(), `.claude-${base}`)
}

/** pasta vem do main (padrão calculado ou seletor do Windows), nunca do renderer. */
export function criarPerfil(nome: unknown, pasta: string): PerfilConta {
  const limpo = texto(nome, 'Nome do perfil', LIMITE_NOME_PERFIL, true)
  if (limpo.toLowerCase() === PERFIL_PADRAO.toLowerCase()) throw new ErroKanban(`"${PERFIL_PADRAO}" já é o perfil sem pasta própria`)
  const absoluta = resolve(pasta)
  if (absoluta === resolve(homedir(), '.claude')) {
    throw new ErroKanban('Essa é a pasta do perfil Padrão. Escolha outra para o novo perfil.')
  }
  const repetido = banco()
    .prepare('SELECT nome FROM perfis WHERE lower(nome) = lower(?) OR lower(pasta) = lower(?)')
    .get(limpo, absoluta) as { nome: string } | undefined
  if (repetido) throw new ErroKanban(`O perfil ${repetido.nome} já usa esse nome ou essa pasta`)
  mkdirSync(absoluta, { recursive: true })
  const id = `perfil-${Date.now().toString(36)}`
  banco().prepare('INSERT INTO perfis (id, nome, pasta, criado_em) VALUES (?, ?, ?, ?)').run(id, limpo, absoluta, agora())
  avisarPerfis()
  return { id, nome: limpo, pasta: absoluta }
}

export function removerPerfil(id: unknown): void {
  if (typeof id !== 'string') throw new ErroKanban('Perfil inválido')
  banco().prepare('DELETE FROM perfis WHERE id = ?').run(id)
  avisarPerfis()
  mudancas.emit('cards')
}

/** Nome para mostrar e gravar nos eventos. */
export function nomeDoPerfil(perfil: PerfilConta | null): string {
  return perfil?.nome ?? PERFIL_PADRAO
}
