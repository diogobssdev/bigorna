import { app, BrowserWindow, ipcMain } from 'electron'
import { autoUpdater } from 'electron-updater'
import { IPC, type EstadoAtualizacao } from '../shared/api'
import { assertTrustedSender } from './security'

/**
 * Atualização pelo GitHub Releases (electron-updater). O renderer só pede
 * "procure" e "instale"; de onde baixa e o que roda ficam aqui. O pacote novo
 * é conferido pelo sha512 do latest.yml antes de instalar.
 */
let estado: EstadoAtualizacao = { fase: app.isPackaged ? 'parada' : 'indisponivel' }

function publicar(novo: EstadoAtualizacao): void {
  estado = novo
  for (const win of BrowserWindow.getAllWindows()) win.webContents.send(IPC.atualizacaoMudou, estado)
}

/** Erro do updater vem com pilha e URL; para a tela basta o essencial. */
function mensagemCurta(erro: unknown): string {
  const texto = erro instanceof Error ? erro.message : String(erro)
  if (/ENOTFOUND|ECONNREFUSED|ETIMEDOUT|ERR_INTERNET|net::/i.test(texto)) return 'Sem conexão com o GitHub agora.'
  return texto.split('\n')[0].slice(0, 200)
}

/** Sem release publicado não há o que baixar: para quem usa, isso é estar em dia. */
function semVersaoPublicada(erro: unknown): boolean {
  const texto = erro instanceof Error ? erro.message : String(erro)
  return /No published versions|Unable to find latest version|HttpError: 404/i.test(texto)
}

function falhou(erro: unknown): void {
  if (semVersaoPublicada(erro)) publicar({ fase: 'em-dia' })
  else publicar({ fase: 'erro', versao: estado.versao, erro: mensagemCurta(erro) })
}

function procurar(): void {
  // Já procurando, baixando ou com a versão pronta: nada a fazer.
  if (estado.fase !== 'parada' && estado.fase !== 'em-dia' && estado.fase !== 'erro') return
  autoUpdater.checkForUpdates().catch(falhou)
}

export function registrarAtualizacao(): void {
  ipcMain.handle(IPC.atualizacaoLer, (event): EstadoAtualizacao => {
    assertTrustedSender(event)
    return estado
  })
  ipcMain.handle(IPC.atualizacaoProcurar, (event): void => {
    assertTrustedSender(event)
    procurar()
  })
  ipcMain.handle(IPC.atualizacaoInstalar, (event): void => {
    assertTrustedSender(event)
    // Só instala o que já foi baixado e conferido.
    if (estado.fase !== 'pronta') return
    // Silencioso e reabrindo sozinho: a pessoa só vê o app voltar na versão nova.
    autoUpdater.quitAndInstall(true, true)
  })

  // No npm run dev não há app-update.yml nem instalador para trocar.
  if (!app.isPackaged) return

  // Baixa em segundo plano assim que acha: o aviso só aparece com tudo pronto,
  // e um clique basta. Se a pessoa não reiniciar, a versão entra ao fechar o app.
  autoUpdater.autoDownload = true
  autoUpdater.autoInstallOnAppQuit = true
  autoUpdater.allowPrerelease = false
  autoUpdater.logger = null

  autoUpdater.on('checking-for-update', () => publicar({ fase: 'procurando' }))
  autoUpdater.on('update-not-available', () => publicar({ fase: 'em-dia' }))
  autoUpdater.on('update-available', (info) => publicar({ fase: 'baixando', versao: info.version, progresso: 0 }))
  autoUpdater.on('download-progress', (p) =>
    publicar({ fase: 'baixando', versao: estado.versao, progresso: Math.round(p.percent) })
  )
  autoUpdater.on('update-downloaded', (info) => publicar({ fase: 'pronta', versao: info.version }))
  autoUpdater.on('error', falhou)
}
