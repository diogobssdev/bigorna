import { execFile } from 'node:child_process'

export interface OpcoesGit {
  timeout?: number
  /** Variáveis somadas ao ambiente (ex.: GIT_INDEX_FILE para um índice temporário). */
  env?: Record<string, string>
  /** Texto mandado pela entrada padrão (listas de caminhos, mensagem de commit). */
  entrada?: string
  /** Sem trim: saídas com -z terminam em NUL e o trim não pode comer nada. */
  bruto?: boolean
  /** Teto da saída, em bytes. Diff grande demais vira erro em vez de travar a memória. */
  maxSaida?: number
}

/** Erro do git com a última linha que ele escreveu, para mostrar a quem usa. */
export class ErroGit extends Error {}

/**
 * O git roda direto, sem shell: nada que venha de card ou de arquivo vira
 * comando. Sem dependência do resto do main, para os testes rodarem em Node puro.
 */
export function rodarGit(pasta: string, args: string[], opcoes: OpcoesGit = {}): Promise<string> {
  return new Promise((ok, falha) => {
    const filho = execFile(
      'git',
      ['-C', pasta, ...args],
      {
        windowsHide: true,
        timeout: opcoes.timeout ?? 60_000,
        maxBuffer: opcoes.maxSaida ?? 64 * 1024 * 1024,
        env: opcoes.env ? { ...process.env, ...opcoes.env } : process.env,
        encoding: 'utf8'
      },
      (erro, saida, saidaErro) => {
        if (erro) {
          const motivo = String(saidaErro).trim().split('\n').at(-1) || erro.message
          falha(new ErroGit(`Git: ${motivo}`))
          return
        }
        ok(opcoes.bruto ? String(saida) : String(saida).trim())
      }
    )
    if (opcoes.entrada !== undefined) filho.stdin?.end(opcoes.entrada, 'utf8')
    else filho.stdin?.end()
  })
}
