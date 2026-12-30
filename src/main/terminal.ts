import { existsSync } from 'node:fs'
import { homedir } from 'node:os'
import { delimiter, join } from 'node:path'
import { app, ipcMain, webContents, type IpcMainEvent, type WebContents } from 'electron'
import { spawn, type IPty } from 'node-pty'
import { IPC, LIMITES_TERMINAL, MODOS_PERMISSAO, MODO_PADRAO, type PerfilConta, type SessaoTerminal, type TamanhoTerminal } from '../shared/api'
import { consumirPedido } from './automacoes'
import { esquecerTurnos } from './evals'
import { lerConversa } from './historico'
import { dadosDoTerminal, esquecerTerminalIa, registrarTerminalIa } from './ia'
import {
  ErroKanban,
  comPerfil,
  definirPerfilDoCard,
  idCard,
  lerCard,
  mudancas,
  projetoDoCard,
  projetoPorId,
  registrarEventoExterno
} from './kanban'
import { nomeDoPerfil, perfilPorId } from './perfis'
import { conexaoLocal } from './mcp'
import { assertTrustedSender } from './security'
import { esquecerCardDaAba, pedidoVemDeBot } from './cardDaAba'
import { garantirWorktree } from './worktree'
import { esquecerTarefaDaAba, garantirBase, registrarTarefaDaAba } from './revisao'
import { avisarDaAba } from './notificacoes'

interface Sessao {
  pty: IPty
  shell: Shell
  cardId: string | null
  /** Projeto da aba sem card: dá a pasta e o modo de permissão. */
  projetoId: string | null
  perfil: PerfilConta | null
  /** Pasta onde o shell abriu (a do projeto, a do worktree ou a pessoal). */
  pasta: string
  dono: number
  /** Conversa do histórico que o Claude Code retoma ao abrir (--resume). */
  retomar: string | null
  pendente: string
  agendado: NodeJS.Timeout | null
}

interface Shell {
  arquivo: string
  args: string[]
  nome: string
  /** Define como montar a linha de comando que o main digita no shell. */
  tipo: 'powershell' | 'posix'
}

const sessoes = new Map<number, Sessao>()
const janelasObservadas = new Set<number>()
let proximoId = 1

// Junta a saída em lotes curtos: uma mensagem de IPC por pedaço do pty
// afoga o renderer quando o Claude Code redesenha a tela inteira.
const INTERVALO_LOTE_MS = 8

function acharNoPath(executavel: string): string | undefined {
  const pastas = (process.env.PATH ?? '').split(delimiter).filter(Boolean)
  for (const pasta of pastas) {
    const caminho = join(pasta, executavel)
    if (existsSync(caminho)) return caminho
  }
  return undefined
}

/** O main escolhe o shell. O renderer nunca diz o que executar. */
function escolherShell(): Shell {
  if (process.platform === 'win32') {
    const pwshPadrao = join(process.env.ProgramFiles ?? 'C:\\Program Files', 'PowerShell', '7', 'pwsh.exe')
    const pwsh = acharNoPath('pwsh.exe') ?? (existsSync(pwshPadrao) ? pwshPadrao : undefined)
    if (pwsh) return { arquivo: pwsh, args: ['-NoLogo'], nome: 'PowerShell 7', tipo: 'powershell' }

    const sistema = process.env.SystemRoot ?? 'C:\\Windows'
    return {
      arquivo: join(sistema, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe'),
      args: ['-NoLogo'],
      nome: 'Windows PowerShell',
      tipo: 'powershell'
    }
  }

  // Fora do Windows só para desenvolver o próprio app.
  const shell = process.env.SHELL || '/bin/bash'
  return { arquivo: shell, args: ['-l'], nome: shell.split('/').pop() ?? 'shell', tipo: 'posix' }
}

/** Ambiente do shell sem as variáveis internas do Electron, que confundem o Node de lá. */
function ambienteDoShell(terminalId: number, cardId: string | null, perfil: PerfilConta | null): Record<string, string> {
  const ambiente: Record<string, string> = {}
  for (const [chave, valor] of Object.entries(process.env)) {
    if (valor === undefined || chave.startsWith('ELECTRON_')) continue
    ambiente[chave] = valor
  }
  // Perfil de conta: o Claude Code deste shell lê login e configuração da pasta
  // do perfil. Sem perfil, vale o que o usuário já tinha (~/.claude ou o próprio
  // CLAUDE_CONFIG_DIR dele).
  if (perfil) ambiente.CLAUDE_CONFIG_DIR = perfil.pasta
  ambiente.COLORTERM = 'truecolor'
  ambiente.TERM_PROGRAM = 'Bigorna'
  ambiente.TERM_PROGRAM_VERSION = app.getVersion()

  // O Claude Code expande essas variáveis no arquivo de config do MCP. Assim o
  // token fica só na memória do app e no ambiente dos shells que ele abriu.
  const local = conexaoLocal()
  if (local) {
    ambiente.BIGORNA_MCP_URL = local.url
    ambiente.BIGORNA_MCP_TOKEN = local.token
  }
  // Os hooks mandam este número de volta, e o main sabe de qual card ele é.
  ambiente.BIGORNA_TERMINAL_ID = String(terminalId)
  if (cardId) ambiente.BIGORNA_CARD_ID = cardId
  return ambiente
}

/** Aspas simples nos dois shells: nada dentro delas é interpretado. */
function citar(valor: string, tipo: Shell['tipo']): string {
  return tipo === 'powershell'
    ? `'${valor.replaceAll("'", "''")}'`
    : `'${valor.replaceAll("'", "'\\''")}'`
}

/** O main monta o comando; o renderer só pede "abra o Claude Code". */
function comandoClaude(sessao: Sessao, pedido?: string): string {
  const local = conexaoLocal()
  if (!local) return 'claude\r'
  const partes = [
    'claude',
    // Sempre explícito, para não depender da configuração do usuário. O padrão
    // é o automático; o projeto pode escolher outro modo da lista fechada, e só
    // cards dele usam.
    '--permission-mode',
    modoDaSessao(sessao),
    '--mcp-config',
    citar(local.arquivoMcp, sessao.shell.tipo),
    '--settings',
    citar(local.arquivoSettings, sessao.shell.tipo),
    '--plugin-dir',
    citar(local.pastaPlugin, sessao.shell.tipo),
    '--append-system-prompt-file',
    citar(local.arquivoInstrucoes, sessao.shell.tipo)
  ]
  // Retomar volta à conversa como ela estava: sem pedido novo. O id foi
  // conferido (UUID) ao ler o histórico, então não carrega nada para o shell.
  if (sessao.retomar && !pedido) partes.push('--resume', citar(sessao.retomar, sessao.shell.tipo))
  // Só o id vai no comando: o conteúdo do card a IA lê pelo MCP. Assim nenhum
  // texto escrito no card chega ao shell como comando.
  else if (pedido) partes.push(citar(pedido, sessao.shell.tipo))
  else if (sessao.cardId) partes.push(citar(promptDoCard(sessao.cardId), sessao.shell.tipo))
  return `${partes.join(' ')}\r`
}

/**
 * Args do PowerShell com uma função `claude` que põe no Claude digitado à mão
 * as mesmas opções do botão: MCP, hooks e status line da Bigorna, e o modo de
 * permissão explícito. Sem isso a sessão fica invisível para o app (sem status,
 * uso nem histórico). Vai por -EncodedCommand para nenhum caminho passar pelas
 * regras de aspas da linha de comando do Windows; -NoExit roda depois do
 * perfil do usuário, então vale mesmo que ele tenha um alias próprio.
 */
function argsComClaude(shell: Shell, modo: string): string[] {
  const local = conexaoLocal()
  if (shell.tipo !== 'powershell' || !local) return shell.args
  const c = (valor: string): string => citar(valor, 'powershell')
  const script = [
    'function global:claude {',
    // O executável de verdade (exe, cmd ou ps1 do npm), nunca esta função.
    "  $real = Get-Command -Name 'claude' -CommandType Application, ExternalScript -ErrorAction SilentlyContinue | Select-Object -First 1",
    "  if (-not $real) { Write-Error 'Claude Code não encontrado no PATH'; return }",
    // Subcomando (claude mcp, claude update), ajuda, versão ou o comando que o
    // próprio app digita (já traz --settings) seguem como vieram. Abrir uma
    // conversa é: sem argumentos, só opções, ou um pedido entre aspas.
    "  $passa = $args -contains '--settings' -or ($args | Where-Object { $_ -in '-v', '--version', '-h', '--help' }) -or",
    "    ($args.Count -gt 0 -and -not \"$($args[0])\".StartsWith('-') -and \"$($args[0])\" -notmatch '\\s')",
    '  if ($passa) { & $real.Source @args; return }',
    // Quem digita --permission-mode escolheu; senão vale o do projeto.
    `  $modo = if ($args -contains '--permission-mode') { @() } else { @('--permission-mode', ${c(modo)}) }`,
    // Um texto de sistema próprio na linha de comando vale no lugar do da Bigorna.
    `  $squad = if ($args -match '^--append-system-prompt') { @() } else { @('--append-system-prompt-file', ${c(local.arquivoInstrucoes)}) }`,
    `  & $real.Source @modo --mcp-config ${c(local.arquivoMcp)} --settings ${c(local.arquivoSettings)} --plugin-dir ${c(local.pastaPlugin)} @squad @args`,
    '}'
  ].join('\n')
  return [...shell.args, '-NoExit', '-EncodedCommand', Buffer.from(script, 'utf16le').toString('base64')]
}

function modoDaSessao(sessao: Sessao): string {
  return modoDe(sessao.cardId, sessao.projetoId)
}

/** O modo do projeto do card, senão o do projeto da aba, senão o padrão. */
function modoDe(cardId: string | null, projetoId: string | null): string {
  const projeto = cardId ? projetoDoCard(cardId) : projetoId ? projetoPorId(projetoId) : null
  const modo = projeto?.modoPermissao
  return modo && (MODOS_PERMISSAO as readonly string[]).includes(modo) ? modo : MODO_PADRAO
}

function promptDoCard(cardId: string): string {
  return (
    `Vamos trabalhar no card ${cardId} da Bigorna. ` +
    'Leia o card com a ferramenta contexto_do_card do MCP bigorna (ela traz a passagem de quem trabalhou antes) ' +
    'e mova para Em progresso. ' +
    'Antes de mudar arquivos, me mostre um plano curto e crie as subtarefas no card. ' +
    'Registre o progresso nos marcos importantes. Ao terminar ou parar, atualize a passagem de contexto ' +
    'com atualizar_passagem e, se terminou, mova para Em revisão.'
  )
}

function inteiroEntre(valor: unknown, min: number, max: number): number | undefined {
  return typeof valor === 'number' && Number.isInteger(valor) && valor >= min && valor <= max
    ? valor
    : undefined
}

function lerTamanho(valor: unknown): TamanhoTerminal | undefined {
  if (typeof valor !== 'object' || valor === null) return undefined
  const { cols, rows } = valor as Record<string, unknown>
  const colsOk = inteiroEntre(cols, LIMITES_TERMINAL.colsMin, LIMITES_TERMINAL.colsMax)
  const rowsOk = inteiroEntre(rows, LIMITES_TERMINAL.rowsMin, LIMITES_TERMINAL.rowsMax)
  if (colsOk === undefined || rowsOk === undefined) return undefined
  return { cols: colsOk, rows: rowsOk }
}

/** Para canais sem resposta: erro lançado aqui viraria exceção solta no main. */
function confiavel(event: IpcMainEvent): boolean {
  try {
    assertTrustedSender(event)
    return true
  } catch {
    return false
  }
}

/** Só a janela que abriu a sessão pode mexer nela. */
function sessaoDe(remetente: WebContents, id: unknown): Sessao | undefined {
  if (typeof id !== 'number') return undefined
  const sessao = sessoes.get(id)
  return sessao && sessao.dono === remetente.id ? sessao : undefined
}

function enviar(dono: number, canal: string, ...args: unknown[]): void {
  const destino = webContents.fromId(dono)
  if (destino && !destino.isDestroyed()) destino.send(canal, ...args)
}

function descarregar(id: number, sessao: Sessao): void {
  sessao.agendado = null
  if (!sessao.pendente) return
  enviar(sessao.dono, IPC.terminalDados, id, sessao.pendente)
  sessao.pendente = ''
}

function encerrar(id: number): void {
  const sessao = sessoes.get(id)
  if (!sessao) return
  sessoes.delete(id)
  esquecerTerminalIa(id)
  esquecerTarefaDaAba(id)
  esquecerTurnos(id)
  esquecerCardDaAba(id)
  if (sessao.agendado) clearTimeout(sessao.agendado)
  try {
    sessao.pty.kill()
  } catch {
    // O processo já tinha saído.
  }
}

function encerrarDaJanela(dono: number): void {
  for (const [id, sessao] of sessoes) if (sessao.dono === dono) encerrar(id)
}

/** Recarregar ou fechar a janela não pode deixar shell órfão rodando. */
function observarJanela(janela: WebContents): void {
  if (janelasObservadas.has(janela.id)) return
  janelasObservadas.add(janela.id)
  const dono = janela.id
  janela.on('did-start-navigation', (detalhes) => {
    if (detalhes.isMainFrame && !detalhes.isSameDocument) encerrarDaJanela(dono)
  })
  janela.once('destroyed', () => {
    encerrarDaJanela(dono)
    janelasObservadas.delete(dono)
  })
}

/**
 * Worktree do card (criado agora, se o projeto usa), senão a pasta do projeto,
 * senão a do usuário. Falha no git não impede o terminal: fica registrada no card.
 */
async function pastaDoCard(cardId: string | null): Promise<string> {
  if (!cardId) return homedir()
  try {
    const worktree = await garantirWorktree(cardId)
    if (worktree) return worktree
  } catch (erro) {
    const motivo = erro instanceof ErroKanban ? erro.message : 'erro inesperado'
    registrarEventoExterno(cardId, 'sessao', 'sistema', `Não consegui preparar o worktree (${motivo}). Abri na pasta do projeto.`)
  }
  const projeto = projetoDoCard(cardId)
  return projeto && existsSync(projeto.pasta) ? projeto.pasta : homedir()
}

function abrir(
  janela: WebContents,
  tamanho: TamanhoTerminal,
  cardId: string | null,
  pasta: string,
  perfil: PerfilConta | null,
  retomar: string | null = null,
  projetoId: string | null = null
): SessaoTerminal {
  const abertas = [...sessoes.values()].filter((s) => s.dono === janela.id).length
  if (abertas >= LIMITES_TERMINAL.sessoesPorJanela) {
    throw new Error('Limite de terminais abertos nesta janela')
  }

  const id = proximoId++
  const shell = escolherShell()
  const pty = spawn(shell.arquivo, argsComClaude(shell, modoDe(cardId, projetoId)), {
    name: 'xterm-256color',
    cols: tamanho.cols,
    rows: tamanho.rows,
    cwd: pasta,
    env: ambienteDoShell(id, cardId, perfil)
  })

  const sessao: Sessao = { pty, shell, cardId, projetoId, perfil, pasta, dono: janela.id, retomar, pendente: '', agendado: null }
  sessoes.set(id, sessao)
  registrarTerminalIa(id, cardId, nomeDoPerfil(perfil), perfil?.id ?? null)
  observarJanela(janela)
  // Bots "ao abrir o projeto" olham o projeto da aba: o do card, ou o da aba livre.
  const projetoDaAba = cardId ? (projetoDoCard(cardId)?.id ?? null) : projetoId
  registrarTarefaDaAba(id, { dono: janela.id, cardId, projetoId: projetoDaAba, pasta })
  if (projetoDaAba) mudancas.emit('projeto-aberto', projetoDaAba)

  pty.onData((dados) => {
    sessao.pendente += dados
    sessao.agendado ??= setTimeout(() => descarregar(id, sessao), INTERVALO_LOTE_MS)
  })

  pty.onExit(({ exitCode }) => {
    // Fechada pela Bigorna (aba fechada): a sessão já saiu do mapa e não é erro.
    if (!sessoes.has(id)) return
    if (exitCode !== 0) {
      const aba = abaDoAviso(id)
      if (aba) avisarDaAba(aba, 'erro', 'terminal-fechou', { codigo: exitCode })
    }
    descarregar(id, sessao)
    sessoes.delete(id)
    esquecerTerminalIa(id)
    esquecerTarefaDaAba(id)
    esquecerTurnos(id)
    esquecerCardDaAba(id)
    enviar(sessao.dono, IPC.terminalSaiu, id, exitCode)
  })

  return { id, shell: shell.nome, pasta }
}

/** Para os prints: pasta e processo da aba, só para a janela que a abriu. */
/** Card e projeto da aba, para o texto do aviso (sem dono: quem pede é o próprio main). */
export function abaDoAviso(id: number): { terminalId: number; cardId: string | null; projetoId: string | null } | null {
  const sessao = sessoes.get(id)
  if (!sessao) return null
  const cardId = dadosDoTerminal(id)?.cardId ?? sessao.cardId
  return { terminalId: id, cardId, projetoId: (cardId ? projetoDoCard(cardId)?.id : null) ?? sessao.projetoId }
}

export function dadosDaAba(id: unknown, dono: number): { pasta: string; pid: number; deProjeto: boolean } | null {
  if (typeof id !== 'number') return null
  const sessao = sessoes.get(id)
  if (!sessao || sessao.dono !== dono) return null
  const deProjeto = Boolean(sessao.cardId ? projetoDoCard(sessao.cardId) : sessao.projetoId)
  return { pasta: sessao.pasta, pid: sessao.pty.pid, deProjeto }
}

export function registrarTerminal(): void {
  ipcMain.handle(
    IPC.terminalAbrir,
    async (event, tamanho: unknown, cardId: unknown, perfilId: unknown, projetoId: unknown): Promise<SessaoTerminal> => {
      assertTrustedSender(event)
      const valido = lerTamanho(tamanho)
      if (!valido) throw new Error('Tamanho de terminal inválido')
      let card: string | null = null
      if (cardId !== undefined && cardId !== null) {
        card = idCard(cardId)
        if (!lerCard(card)) throw new Error('Card não encontrado')
      }
      // O renderer só aponta um perfil cadastrado; a pasta vem do banco.
      // undefined = o último perfil do card; null = Padrão.
      const pedido = perfilId === undefined ? (card ? lerCard(card)?.card.perfilId : null) : perfilId
      const perfil = pedido === null || pedido === undefined ? null : perfilPorId(pedido)
      if (pedido && !perfil && perfilId !== undefined) throw new Error('Perfil não encontrado')
      if (card && perfilId !== undefined) definirPerfilDoCard(card, perfil?.id ?? null)
      // Sem card, a aba pode ser de um projeto: o renderer só aponta o id, a pasta vem do banco.
      let projeto: string | null = null
      if (!card && projetoId !== undefined && projetoId !== null) {
        const encontrado = typeof projetoId === 'string' ? projetoPorId(projetoId) : null
        if (!encontrado) throw new Error('Projeto não encontrado')
        if (!existsSync(encontrado.pasta)) throw new Error(`A pasta do projeto não existe mais: ${encontrado.pasta}`)
        projeto = encontrado.id
      }
      const pasta = projeto ? (projetoPorId(projeto)?.pasta ?? homedir()) : await pastaDoCard(card)
      return abrir(event.sender, valido, card, pasta, perfil, null, projeto)
    }
  )

  // Tudo sai do histórico no main: o renderer só aponta qual conversa.
  ipcMain.handle(IPC.terminalRetomar, async (event, tamanho: unknown, conversaId: unknown): Promise<SessaoTerminal> => {
    assertTrustedSender(event)
    const valido = lerTamanho(tamanho)
    if (!valido) throw new Error('Tamanho de terminal inválido')
    const conversa = lerConversa(conversaId)
    const card = conversa.cardId && lerCard(conversa.cardId) ? conversa.cardId : null
    const perfil = conversa.perfilId ? perfilPorId(conversa.perfilId) : null
    if (conversa.perfilId && !perfil) throw new Error('O perfil de conta desta conversa foi removido')
    // O Claude Code acha a conversa pela pasta: tem de ser a mesma de antes.
    if (!existsSync(conversa.pasta)) throw new Error(`A pasta desta conversa não existe mais: ${conversa.pasta}`)
    return abrir(event.sender, valido, card, conversa.pasta, perfil, conversa.id)
  })

  ipcMain.on(IPC.terminalEscrever, (event, id: unknown, dados: unknown) => {
    if (!confiavel(event)) return
    const sessao = sessaoDe(event.sender, id)
    if (!sessao || typeof dados !== 'string') return
    if (dados.length > LIMITES_TERMINAL.bytesPorEscrita) return
    sessao.pty.write(dados)
  })

  ipcMain.on(IPC.terminalRedimensionar, (event, id: unknown, tamanho: unknown) => {
    if (!confiavel(event)) return
    const sessao = sessaoDe(event.sender, id)
    const valido = lerTamanho(tamanho)
    if (sessao && valido) sessao.pty.resize(valido.cols, valido.rows)
  })

  ipcMain.on(IPC.terminalAbrirClaude, async (event, id: unknown, disparoId: unknown) => {
    if (!confiavel(event)) return
    const sessao = sessaoDe(event.sender, id)
    if (!sessao) return
    // Checkpoint antes da tarefa: falha no git não impede o Claude de abrir.
    await garantirBase(id as number).catch(() => undefined)
    if (!sessoes.has(id as number)) return
    // Pedido de automação: o texto vem do main e vale uma vez. Disparo
    // desconhecido não roda nada, em vez de cair no pedido comum. Um bot de
    // comando usa o mesmo canal: a aba é visível e o comando foi aprovado.
    let pedido: string | undefined
    if (disparoId !== undefined) {
      const aprovado = consumirPedido(disparoId, sessao.cardId, sessao.projetoId)
      if (!aprovado) return
      if (aprovado.tipo === 'comando') {
        sessao.pty.write(`${aprovado.texto}\r`)
        if (sessao.cardId) registrarEventoExterno(sessao.cardId, 'comando', 'sistema', aprovado.texto)
        return
      }
      pedido = aprovado.texto
      pedidoVemDeBot(id as number)
    }
    sessao.pty.write(comandoClaude(sessao, pedido))
    const cardId = sessao.cardId
    if (cardId) {
      const nome = nomeDoPerfil(sessao.perfil)
      comPerfil(nome, () => registrarEventoExterno(cardId, 'sessao', 'sistema', `Claude Code aberto neste card (perfil ${nome})`))
    }
  })

  ipcMain.on(IPC.terminalFechar, (event, id: unknown) => {
    if (confiavel(event) && sessaoDe(event.sender, id)) encerrar(id as number)
  })

  app.on('will-quit', () => {
    for (const id of [...sessoes.keys()]) encerrar(id)
  })
}
