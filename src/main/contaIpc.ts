import { app, ipcMain, safeStorage, shell, webContents } from 'electron'
import { readFile, rename, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { IPC, type EstadoConta, type LinhaRanking } from '../shared/api'
import { criarConta } from './conta'
import { SERVIDOR_CONTA } from './contaServidor'
import { janelaPrincipal } from './janela'
import { mudancas } from './kanban'
import type { Servidor } from './nuvem'
import { assertTrustedSender } from './security'

/** Em desenvolvimento dá para apontar para outro projeto por variável de ambiente; o app instalado ignora. */
export function servidorDaConta(): Servidor | null {
  const { BIGORNA_CONTA_URL, BIGORNA_CONTA_CHAVE } = app.isPackaged ? {} : process.env
  const url = (BIGORNA_CONTA_URL || SERVIDOR_CONTA.url).replace(/\/+$/, '')
  const chave = BIGORNA_CONTA_CHAVE || SERVIDOR_CONTA.chave
  return url && chave ? { url, chave } : null
}

/** O refresh token, criptografado para este usuário do Windows. Sem criptografia, o login vale só até fechar. */
const arquivo = (): string => join(app.getPath('userData'), 'conta.bin')
const cofre = {
  async ler(): Promise<string | null> {
    try {
      return (await safeStorage.decryptStringAsync(await readFile(arquivo()))).result
    } catch {
      return null
    }
  },
  async gravar(token: string): Promise<void> {
    if (!(await safeStorage.isAsyncEncryptionAvailable())) return
    // Troca de uma vez: um arquivo pela metade perderia o login.
    await writeFile(`${arquivo()}.novo`, await safeStorage.encryptStringAsync(token))
    await rename(`${arquivo()}.novo`, arquivo())
  },
  apagar: (): Promise<void> => rm(arquivo(), { force: true })
}

export function registrarConta(): void {
  const conta = criarConta({ servidor: servidorDaConta(), cofre, abrirNavegador: (url) => shell.openExternal(url) })

  const handle = <T>(canal: string, trabalho: (...args: unknown[]) => T): void => {
    ipcMain.handle(canal, (event, ...args: unknown[]) => {
      assertTrustedSender(event)
      return trabalho(...args)
    })
  }
  handle(IPC.contaLer, (): EstadoConta => conta.estado())
  handle(IPC.contaEntrar, async (): Promise<void> => {
    await conta.entrar()
    // O navegador ficou na frente: traz a Bigorna de volta quando o login dá certo.
    if (conta.estado().fase === 'dentro') janelaPrincipal()?.focus()
  })
  handle(IPC.contaCancelar, (): void => conta.cancelar())
  handle(IPC.contaSair, (): Promise<void> => conta.sair())
  handle(IPC.contaSalvarPerfil, (nome, visivel): Promise<void> => conta.salvarPerfil(nome, visivel))
  handle(IPC.contaApagar, (): Promise<void> => conta.apagar())
  handle(IPC.contaConcluirBoasVindas, (): void => conta.concluirBoasVindas())
  handle(IPC.contaRanking, (): Promise<LinhaRanking[]> => conta.ranking())

  conta.mudancas.on('mudou', (estado: EstadoConta) => {
    for (const wc of webContents.getAllWebContents()) {
      if (!wc.isDestroyed() && wc.getType() === 'window') wc.send(IPC.contaMudou, estado)
    }
  })
  mudancas.on('cards', () => conta.agendarPublicacao())
  app.on('will-quit', () => conta.parar())
  void conta.iniciar()
}
