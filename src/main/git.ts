import { execFile } from 'node:child_process'
import { ErroKanban } from './kanban'

/** O git roda direto, sem shell: nada do card vira comando. */
export function git(pasta: string, args: string[], timeout = 60_000): Promise<string> {
  return new Promise((ok, falha) => {
    execFile('git', ['-C', pasta, ...args], { windowsHide: true, timeout }, (erro, saida, saidaErro) => {
      if (erro) {
        const motivo = String(saidaErro).trim().split('\n').at(-1) || erro.message
        falha(new ErroKanban(`Git: ${motivo}`))
        return
      }
      ok(String(saida).trim())
    })
  })
}
