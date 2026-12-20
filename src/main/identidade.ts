import { execFile } from 'node:child_process'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { app, type BrowserWindow } from 'electron'
import { comandosDeRegistro, idDoApp, nomeDoApp } from '../shared/identidade'

/**
 * Como o Windows reconhece a Bigorna: o ID de app (AppUserModelID) agrupa a
 * janela na barra de tarefas e é o remetente das notificações. Sem nome e
 * ícone registrados para esse ID, o Windows mostrava o que tinha guardado
 * de uma execução do electron.exe ("Electron", com o ícone dele).
 */

/** Ícone em arquivo solto: o Windows não lê de dentro do app.asar. */
function caminhoDoIcone(): string | null {
  const candidatos = app.isPackaged
    ? [join(process.resourcesPath, 'icon.png')]
    : [join(app.getAppPath(), 'build', 'icon.png'), join(app.getAppPath(), 'resources', 'icon.png')]
  return candidatos.find((c) => existsSync(c)) ?? null
}

/**
 * Nome e ícone do botão na barra de tarefas. No npm run dev o executável é o
 * electron.exe, e sem isso o botão (e o "fixar") levaria o ícone dele.
 */
export function aplicarIdentidadeNaJanela(janela: BrowserWindow): void {
  if (process.platform !== 'win32') return
  const ico = app.isPackaged ? process.execPath : join(app.getAppPath(), 'build', 'icon.ico')
  janela.setAppDetails({
    appId: idDoApp(app.isPackaged),
    appIconPath: existsSync(ico) ? ico : undefined,
    appIconIndex: 0,
    relaunchDisplayName: nomeDoApp(app.isPackaged)
  })
}

/** Chame antes de criar a janela e antes de qualquer notificação. */
export function registrarIdentidade(): void {
  if (process.platform !== 'win32') return
  const id = idDoApp(app.isPackaged)
  app.setAppUserModelId(id)
  // Sem shell: o reg.exe recebe os argumentos prontos. Falhar só deixa o nome antigo.
  for (const args of comandosDeRegistro(id, nomeDoApp(app.isPackaged), caminhoDoIcone())) {
    execFile('reg.exe', args, { windowsHide: true, timeout: 5000 }, () => undefined)
  }
}
