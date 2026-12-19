import { ErroKanban } from './kanban'
import { ErroGit, rodarGit, type OpcoesGit } from './rodarGit'

/** O git roda direto, sem shell: nada do card vira comando. */
export async function git(pasta: string, args: string[], opcoes: number | OpcoesGit = {}): Promise<string> {
  try {
    return await rodarGit(pasta, args, typeof opcoes === 'number' ? { timeout: opcoes } : opcoes)
  } catch (erro) {
    // Quem chama mostra ErroKanban direto na tela; o resto vira "erro inesperado".
    throw erro instanceof ErroGit ? new ErroKanban(erro.message) : erro
  }
}
