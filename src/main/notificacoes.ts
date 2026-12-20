import { BrowserWindow, Notification, nativeImage } from 'electron'
import {
  CONFIG_AVISOS_PADRAO,
  deveAvisar,
  juntarAvisos,
  type Aviso,
  type AvisoJunto,
  type ConfigAvisos,
  type ContextoAvisos,
  type MotivoAviso,
  type TipoAviso
} from '../shared/notificacoes'
import { IPC, type DestinoAviso } from '../shared/api'
import { LADO_CONTADOR, desenharContador } from './contador'
import { fecharFlutuante, mostrarFlutuante } from './avisoFlutuante'
import { windowsAceitaAvisos } from './naoPerturbe'
import { lerCard, projetoDoCard, projetoPorId } from './kanban'
import icone from '../../resources/icon.png?asset'

/**
 * Notificações quando a pessoa não está olhando: decide (regras em
 * shared/notificacoes.ts), junta o que chega em rajada, mostra o toast do
 * Windows e mantém o contador no ícone da barra de tarefas.
 */

/** Avisos que chegam até este tempo depois do primeiro viram uma notificação só. */
const JANELA_JUNTAR_MS = 4000

let janela: BrowserWindow | null = null
let config: ConfigAvisos = CONFIG_AVISOS_PADRAO
let tela: { terminalVisivel: number | null; modoFoco: boolean } = { terminalVisivel: null, modoFoco: false }

/** Rajada atual: os avisos e o toast que os mostra (trocado a cada aviso novo). */
let rajada: { id: string; avisos: Aviso[]; inicio: number; toast: Notification | null } | null = null
let numeroDaRajada = 0
/** Avisos ainda não vistos: viram o número no ícone da barra de tarefas. */
let naoVistos: Aviso[] = []


function contexto(): ContextoAvisos {
  const emFoco = Boolean(janela && !janela.isDestroyed() && janela.isFocused() && !janela.isMinimized() && janela.isVisible())
  return { janelaEmFoco: emFoco, terminalVisivel: tela.terminalVisivel, modoFoco: tela.modoFoco, agora: Date.now() }
}

function atualizarContador(): void {
  if (!janela || janela.isDestroyed() || process.platform !== 'win32') return
  const bitmap = desenharContador(naoVistos.length)
  if (!bitmap) {
    janela.setOverlayIcon(null, '')
    return
  }
  const imagem = nativeImage.createFromBitmap(bitmap, { width: LADO_CONTADOR, height: LADO_CONTADOR })
  const n = naoVistos.length
  janela.setOverlayIcon(imagem, n === 1 ? '1 aviso da Bigorna' : `${n} avisos da Bigorna`)
}

/** Some do contador o que a pessoa já está vendo. */
function marcarVistos(): void {
  const ctx = contexto()
  if (!ctx.janelaEmFoco) return
  const antes = naoVistos.length
  naoVistos = naoVistos.filter((a) => a.tipo !== 'card' && (a.terminalId === null || a.terminalId !== ctx.terminalVisivel))
  if (naoVistos.length !== antes) atualizarContador()
}

/** Traz a Bigorna para frente e pede ao renderer a aba ou o card do aviso. */
function abrirDestino(aviso: Aviso, revisao: boolean): void {
  if (!janela || janela.isDestroyed()) return
  if (janela.isMinimized()) janela.restore()
  janela.show()
  janela.focus()
  const destino: DestinoAviso = { terminalId: aviso.terminalId, cardId: aviso.cardId, revisao }
  janela.webContents.send(IPC.avisosAbrir, destino)
  naoVistos = naoVistos.filter((a) => a !== aviso && !(a.terminalId !== null && a.terminalId === aviso.terminalId))
  atualizarContador()
}

/** O id vira o Tag do toast no Windows: o mesmo id troca o toast da rajada na central, em vez de somar outro. */
function mostrarToast(id: string, junto: AvisoJunto): Notification | null {
  if (!config.nativo || !Notification.isSupported()) return null
  const { texto, principal } = junto
  const comRevisao = junto.quantidade === 1 && principal.motivo === 'pronta-com-mudancas' && principal.terminalId !== null
  const toast = new Notification({
    id,
    groupId: 'bigorna',
    title: texto.titulo,
    body: texto.projeto ? `${texto.linha}\n${texto.projeto}` : texto.linha,
    icon: icone,
    // Com o pop-up ligado, o som sai dele: o toast fica mudo para não tocar dois.
    silent: !config.som || config.flutuante,
    actions: comRevisao ? [{ type: 'button', text: 'Abrir revisão' }] : []
  })
  toast.on('click', () => abrirDestino(principal, false))
  toast.on('action', () => abrirDestino(principal, true))
  toast.show()
  return toast
}

/** O pop-up é uma janela comum: no Não Perturbe do Windows (e em tela cheia) ele cala. */
async function mostrarPopup(junto: AvisoJunto): Promise<void> {
  if (!(await windowsAceitaAvisos())) return
  const { texto, principal, quantidade } = junto
  const revisao = quantidade === 1 && principal.motivo === 'pronta-com-mudancas' && principal.terminalId !== null
  await mostrarFlutuante(
    { tipo: principal.tipo, titulo: texto.titulo, linha: texto.linha, projeto: texto.projeto, quantidade, revisao, som: config.som },
    (acao) => abrirDestino(principal, acao === 'revisao')
  )
}

function mostrar(): void {
  if (!rajada) return
  const junto = juntarAvisos(rajada.avisos)
  rajada.toast = mostrarToast(rajada.id, junto)
  if (config.flutuante) void mostrarPopup(junto)
}

export function avisar(aviso: Aviso): void {
  if (!deveAvisar(aviso, config, contexto())) return
  naoVistos.push(aviso)
  atualizarContador()
  const agora = Date.now()
  if (!rajada || agora - rajada.inicio > JANELA_JUNTAR_MS) rajada = { id: `aviso-${++numeroDaRajada}-${agora}`, avisos: [], inicio: agora, toast: null }
  rajada.avisos.push(aviso)
  mostrar()
}

/* ───────────── de onde vêm ───────────── */

function doCard(cardId: string | null): { cardTitulo: string | null; projeto: string | null } {
  if (!cardId) return { cardTitulo: null, projeto: null }
  return { cardTitulo: lerCard(cardId)?.card.titulo ?? null, projeto: projetoDoCard(cardId)?.nome ?? null }
}

/** Aviso de uma aba do terminal: o card e o projeto saem do banco, nunca da CLI. */
export function avisarDaAba(
  aba: { terminalId: number; cardId: string | null; projetoId: string | null },
  tipo: TipoAviso,
  motivo: MotivoAviso,
  extra: { codigo?: number } = {}
): void {
  const dados = doCard(aba.cardId)
  const projeto = dados.projeto ?? (aba.projetoId ? (projetoPorId(aba.projetoId)?.nome ?? null) : null)
  avisar({ tipo, motivo, terminalId: aba.terminalId, cardId: aba.cardId, cardTitulo: dados.cardTitulo, projeto, ...extra })
}

export function avisarCardMovido(cardId: string, coluna: string): void {
  avisar({ tipo: 'card', motivo: 'movido', terminalId: null, cardId, coluna, ...doCard(cardId) })
}

/* ───────────── o que o renderer conta ───────────── */

export function configurarAvisos(novo: ConfigAvisos): void {
  config = novo
}

export function informarTela(novo: { terminalVisivel: number | null; modoFoco: boolean }): void {
  tela = novo
  marcarVistos()
}

export function iniciarAvisos(principal: BrowserWindow): void {
  janela = principal
  principal.on('focus', marcarVistos)
  principal.on('closed', () => {
    janela = null
    // Sem a janela principal, o pop-up não pode segurar o app aberto.
    fecharFlutuante()
  })
}
