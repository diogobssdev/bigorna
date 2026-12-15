import { FORMATO_DATA, type CommitDoDia, type DiaDeTrabalho, type Projeto } from '../shared/api'
import { git } from './git'
import { ErroKanban, eventosEntre, listarProjetos } from './kanban'

/**
 * Diário de bordo: junta os eventos dos cards e os seus commits de um dia.
 * Só lê. O rascunho da daily é montado no renderer e só sai da máquina
 * se você copiar e colar.
 */

const SEPARADOR = '\x1f'
const COMMITS_POR_PROJETO = 200

/** De meia-noite a meia-noite no fuso desta máquina, em ISO (UTC). */
function intervaloDoDia(data: string): { inicio: Date; fim: Date } {
  if (typeof data !== 'string' || !FORMATO_DATA.test(data)) throw new ErroKanban('Data inválida')
  const [ano, mes, dia] = data.split('-').map(Number)
  const inicio = new Date(ano, mes - 1, dia)
  if (inicio.getFullYear() !== ano || inicio.getMonth() !== mes - 1 || inicio.getDate() !== dia) {
    throw new ErroKanban('Data inválida')
  }
  return { inicio, fim: new Date(ano, mes - 1, dia + 1) }
}

/**
 * Seus commits do dia no projeto, em todas as branches (worktrees inclusos).
 * Sem user.email no git não dá para saber quais são seus: o projeto fica de fora
 * em vez de mostrar commits dos colegas como se fossem seus.
 */
async function commitsDoProjeto(projeto: Projeto, inicio: Date, fim: Date): Promise<CommitDoDia[]> {
  const email = await git(projeto.pasta, ['config', 'user.email'], 15_000)
  if (!email) throw new ErroKanban('sem user.email')
  const saida = await git(
    projeto.pasta,
    [
      'log',
      '--all',
      '--no-merges',
      `--since=${inicio.toISOString()}`,
      `--until=${fim.toISOString()}`,
      '--fixed-strings',
      `--author=${email}`,
      `-n${COMMITS_POR_PROJETO}`,
      `--pretty=format:%h${'%x1f'}%s${'%x1f'}%cI`
    ],
    15_000
  )
  return saida
    .split('\n')
    .filter(Boolean)
    .map((linha) => {
      const [hash = '', assunto = '', em = ''] = linha.split(SEPARADOR)
      return { projeto: projeto.nome, hash, assunto, em }
    })
}

export async function diaDeTrabalho(data: unknown): Promise<DiaDeTrabalho> {
  const { inicio, fim } = intervaloDoDia(data as string)
  const eventos = eventosEntre(inicio.toISOString(), fim.toISOString())
  const semGit: string[] = []
  const porProjeto = await Promise.all(
    listarProjetos().map((projeto) =>
      commitsDoProjeto(projeto, inicio, fim).catch(() => {
        semGit.push(projeto.nome)
        return []
      })
    )
  )
  const commits = porProjeto.flat().sort((a, b) => a.em.localeCompare(b.em))
  return { data: data as string, eventos, commits, semGit }
}
