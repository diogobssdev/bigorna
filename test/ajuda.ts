import { mkdtempSync, realpathSync, rmSync, writeFileSync, mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { rodarGit } from '../src/main/rodarGit.ts'

/** Repositório git descartável, com identidade própria para não depender da máquina. */
export async function repoTemporario(): Promise<{ pasta: string; apagar: () => void }> {
  // realpath: o tmpdir do Windows pode vir com nome curto (DIOGOB~1), e o git devolve o longo.
  const pasta = realpathSync.native(mkdtempSync(join(tmpdir(), 'bigorna-teste-')))
  await rodarGit(pasta, ['init', '-q', '-b', 'main'])
  await rodarGit(pasta, ['config', 'user.name', 'Teste'])
  await rodarGit(pasta, ['config', 'user.email', 'teste@exemplo.invalid'])
  await rodarGit(pasta, ['config', 'core.autocrlf', 'false'])
  await rodarGit(pasta, ['config', 'commit.gpgsign', 'false'])
  return { pasta, apagar: () => rmSync(pasta, { recursive: true, force: true }) }
}

export function escrever(pasta: string, caminho: string, conteudo: string): void {
  const alvo = join(pasta, caminho)
  mkdirSync(dirname(alvo), { recursive: true })
  writeFileSync(alvo, conteudo, 'utf8')
}

export async function commitar(pasta: string, mensagem: string): Promise<void> {
  await rodarGit(pasta, ['add', '-A'])
  await rodarGit(pasta, ['commit', '-q', '-m', mensagem])
}
