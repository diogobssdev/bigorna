import { execFile } from 'node:child_process'
import { existsSync } from 'node:fs'
import { basename, dirname, join, resolve } from 'node:path'
import { ErroKanban, definirWorktree, lerCard, projetoDoCard, registrarEventoExterno } from './kanban'

/**
 * Um git worktree por card: dois cards andam em paralelo, cada um na sua
 * branch, sem um Claude Code pisar no outro. A Bigorna só cria e remove
 * worktree; nunca força remoção nem apaga branch.
 */

/** O git roda direto, sem shell: nada do card vira comando. */
function git(pasta: string, args: string[]): Promise<string> {
  return new Promise((ok, falha) => {
    execFile('git', ['-C', pasta, ...args], { windowsHide: true, timeout: 60_000 }, (erro, saida, saidaErro) => {
      if (erro) {
        const motivo = String(saidaErro).trim().split('\n').at(-1) || erro.message
        falha(new ErroKanban(`Git: ${motivo}`))
        return
      }
      ok(String(saida).trim())
    })
  })
}

/** Mesma pasta, venha com barra normal (git) ou invertida (Windows). */
function mesmaPasta(a: string, b: string): boolean {
  const normal = (p: string): string => resolve(p).toLowerCase()
  return normal(a) === normal(b)
}

/**
 * Fora do repositório, ao lado dele: <pai>/<repo>.worktrees/<card>.
 * Dentro do repo o worktree apareceria como pasta nova para o git e para o editor.
 */
export function pastaDoWorktree(pastaProjeto: string, cardId: string): string {
  return join(dirname(pastaProjeto), `${basename(pastaProjeto)}.worktrees`, cardId.toLowerCase())
}

const ramoDoCard = (cardId: string): string => `bigorna/${cardId.toLowerCase()}`

async function worktreesDoRepo(pastaProjeto: string): Promise<string[]> {
  const lista = await git(pastaProjeto, ['worktree', 'list', '--porcelain'])
  return lista
    .split('\n')
    .filter((linha) => linha.startsWith('worktree '))
    .map((linha) => linha.slice('worktree '.length))
}

/**
 * Devolve a pasta onde o terminal do card deve abrir: o worktree dele, criado
 * agora se preciso, ou null quando o projeto não usa worktree.
 */
export async function garantirWorktree(cardId: string): Promise<string | null> {
  const projeto = projetoDoCard(cardId)
  const detalhe = lerCard(cardId)
  if (!projeto?.worktree || !detalhe || !existsSync(projeto.pasta)) return null
  if (detalhe.card.worktree && existsSync(detalhe.card.worktree)) return detalhe.card.worktree

  await git(projeto.pasta, ['rev-parse', '--is-inside-work-tree']).catch(() => {
    throw new ErroKanban(`${projeto.nome} não é um repositório git`)
  })

  const destino = pastaDoWorktree(projeto.pasta, cardId)
  const ramo = ramoDoCard(cardId)
  if (existsSync(destino)) {
    // Sobra de antes (o banco perdeu a referência): só reaproveita se for mesmo um worktree deste repo.
    const conhecidos = await worktreesDoRepo(projeto.pasta)
    if (!conhecidos.some((p) => mesmaPasta(p, destino))) {
      throw new ErroKanban(`A pasta ${destino} já existe e não é um worktree deste repositório`)
    }
  } else {
    // Worktree apagado à mão continua registrado no git e prende a branch.
    await git(projeto.pasta, ['worktree', 'prune'])
    const ramoExiste = (await git(projeto.pasta, ['branch', '--list', ramo])) !== ''
    await git(projeto.pasta, ramoExiste ? ['worktree', 'add', destino, ramo] : ['worktree', 'add', '-b', ramo, destino])
    registrarEventoExterno(
      cardId,
      'sessao',
      'sistema',
      `Worktree criado em ${destino}, na branch ${ramo}. Dependências (node_modules etc.) não vêm junto.`
    )
  }
  definirWorktree(cardId, destino)
  return destino
}

/** Remove o worktree do card sem --force: com mudança não commitada, o git recusa e a mensagem volta. */
export async function removerWorktree(cardId: string): Promise<void> {
  const detalhe = lerCard(cardId)
  if (!detalhe) throw new ErroKanban(`Card ${cardId} não existe`)
  const pasta = detalhe.card.worktree
  if (!pasta) return
  const projeto = projetoDoCard(cardId)
  if (existsSync(pasta)) {
    if (!projeto) throw new ErroKanban('O card não tem mais projeto; remova o worktree pelo git')
    await git(projeto.pasta, ['worktree', 'remove', pasta]).catch((erro: unknown) => {
      // A mensagem do git sugere --force; aqui a saída é commitar ou descartar.
      if (erro instanceof Error && /modified or untracked/.test(erro.message)) {
        throw new ErroKanban('O worktree tem mudanças não commitadas. Commite ou descarte antes de remover.')
      }
      throw erro
    })
  }
  definirWorktree(cardId, null)
  registrarEventoExterno(cardId, 'sessao', 'sistema', `Worktree removido. A branch ${ramoDoCard(cardId)} continua no repositório.`)
}
