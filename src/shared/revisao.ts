import type { ArquivoDiff } from './diff'

/**
 * Resumo e mensagem de commit sugerida da revisão, sem IA: saem das
 * contagens do diff e do título do card. Puro, igual no main e na tela.
 */

function plural(n: number, um: string, varios: string): string {
  return `${n} ${n === 1 ? um : varios}`
}

/** "3 arquivos: 1 criado, 2 alterados · +120 −30" */
export function resumoDaRevisao(arquivos: ArquivoDiff[]): string {
  if (arquivos.length === 0) return 'Nada mudou desde o início da tarefa.'
  const conta = (estado: ArquivoDiff['estado']): number => arquivos.filter((a) => a.estado === estado).length
  const partes = [
    conta('criado') && plural(conta('criado'), 'criado', 'criados'),
    conta('alterado') && plural(conta('alterado'), 'alterado', 'alterados'),
    conta('renomeado') && plural(conta('renomeado'), 'renomeado', 'renomeados'),
    conta('apagado') && plural(conta('apagado'), 'apagado', 'apagados')
  ].filter(Boolean)
  const entrou = arquivos.reduce((t, a) => t + a.entrou, 0)
  const saiu = arquivos.reduce((t, a) => t + a.saiu, 0)
  return `${plural(arquivos.length, 'arquivo', 'arquivos')}: ${partes.join(', ')} · +${entrou} −${saiu}`
}

const EH_TESTE = /(^|\/)(tests?|__tests__|spec)\/|\.(test|spec)\.[a-z]+$/i
const EH_DOC = /\.(md|mdx|rst|adoc)$/i

/** Tipo do Conventional Commits pelo título do card e pelos arquivos. */
export function tipoDoCommit(titulo: string, arquivos: ArquivoDiff[]): string {
  const caminhos = arquivos.map((a) => a.caminho)
  if (caminhos.length > 0 && caminhos.every((c) => EH_DOC.test(c))) return 'docs'
  if (caminhos.length > 0 && caminhos.every((c) => EH_TESTE.test(c))) return 'test'
  const t = titulo.toLowerCase()
  if (/\b(corrig|conserta|arruma|bug|erro|falha|fix)/.test(t)) return 'fix'
  if (/\b(refator|reorganiz|limpa|renomeia)/.test(t)) return 'refactor'
  if (/\b(atualiza dependên|dependência|versão|chore)/.test(t)) return 'chore'
  return 'feat'
}

/**
 * "feat: adiciona filtro por data (CARD-12)". Sem card, usa o nome do
 * arquivo quando há um só, para a pessoa só ajustar.
 */
export function mensagemSugerida(arquivos: ArquivoDiff[], card: { id: string; titulo: string } | null): string {
  const tipo = tipoDoCommit(card?.titulo ?? '', arquivos)
  if (card) {
    const titulo = card.titulo.trim().replace(/[.!]+$/, '')
    const assunto = titulo.charAt(0).toLowerCase() + titulo.slice(1)
    return `${tipo}: ${assunto} (${card.id})`
  }
  if (arquivos.length === 1) {
    const nome = arquivos[0].caminho.split('/').at(-1) ?? arquivos[0].caminho
    const verbo = arquivos[0].estado === 'criado' ? 'cria' : arquivos[0].estado === 'apagado' ? 'remove' : 'atualiza'
    return `${tipo}: ${verbo} ${nome}`
  }
  return `${tipo}: `
}
