import type { ConfigEvals, EvalDetalhe, EvalResumo, Licao } from '../shared/evals'
import { configEvals, configurarEvals, lerEval, listarEvals, listarLicoes, reavaliarEval, removerLicao, revisarEval } from './evals'
import { BrowserWindow, app, dialog, ipcMain, webContents } from 'electron'
import { readFile, stat, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import {
  IPC,
  type Card,
  type CardDetalhe,
  type Checkpoint,
  type LinhaDoTempo,
  type ImagemNoTerminal,
  type ResultadoImportacao,
  type ResultadoVolta,
  type RevisaoTarefa,
  type ConfigProjeto,
  type AbaDeDisparo,
  type Automacao,
  type ContextoProjeto,
  type Disparo,
  type DiaDeTrabalho,
  type EdicaoCard,
  type EventoComCard,
  type MetricasSprint,
  type NovoCard,
  type PerfilConta,
  type Projeto,
  type ResumoEvolucao,
  type SessaoIa,
  type UsoDaConta,
  type ConversaAntiga
} from '../shared/api'
import {
  confirmarDisparo,
  criarAutomacao,
  editarAutomacao,
  iniciarAutomacoes,
  ligarAutomacao,
  listarAutomacoes,
  listarDisparos,
  recusarDisparo,
  removerAutomacao
} from './automacoes'
import { checkpointManual, iniciarGitNoProjeto, linhaDoTempo, voltarAoCheckpoint } from './checkpoints'
import { colarImagem, descartarImagem, limparPrintsAoAbrir, soltarImagem } from './imagens'
import { criarPrompt, editarPrompt, importarPrompts, listarPrompts, promptsPorId, removerPrompt, restaurarIniciais } from './prompts'
import { LIMITES_PROMPT, lerArquivoPrompts, paraArquivo, type Prompt } from '../shared/prompts'
import { lerContexto, salvarContexto } from './contexto'
import { aoTerminarTarefa, aprovar, avisosRevisao, desfazer, lerRevisao, marcarInicio } from './revisao'
import { diaDeTrabalho } from './diario'
import { evolucaoEmMarkdown, resumoEvolucao } from './evolucao'
import { esquecerConversa, listarConversas } from './historico'
import { limitesPorConta, listarSessoes, mudancasIa } from './ia'
import { avisarCardMovido, avisarDaAba, configurarAvisos, informarTela } from './notificacoes'
import { abaDoAviso } from './terminal'
import { lerConfigAvisos, type MotivoAviso, type TipoAviso } from '../shared/notificacoes'
import {
  ErroKanban,
  adicionarProjeto,
  coluna,
  comentarCard,
  configurarProjeto,
  criarCard,
  criarSubtarefa,
  editarCard,
  excluirCard,
  idCard,
  lerCard,
  listarCards,
  listarProjetos,
  marcarSubtarefa,
  moverCard,
  mudancas,
  registroRecente,
  removerProjeto,
  removerSubtarefa
} from './kanban'
import { assertTrustedSender } from './security'
import { criarPerfil, listarPerfis, pastaPadraoDoPerfil, removerPerfil } from './perfis'
import { removerWorktree } from './worktree'
import { lerMetricas, lerRecorte, novoSprint } from './metricas'

/** Só copia os campos conhecidos: nada extra que venha do renderer passa adiante. */
function objeto(valor: unknown): Record<string, unknown> {
  if (typeof valor !== 'object' || valor === null || Array.isArray(valor)) throw new ErroKanban('Dados inválidos')
  return valor as Record<string, unknown>
}

function lerNovoCard(valor: unknown): NovoCard {
  const o = objeto(valor)
  return {
    titulo: o.titulo as string,
    descricao: o.descricao as string | undefined,
    criterios: o.criterios as string | undefined,
    coluna: o.coluna === undefined ? undefined : coluna(o.coluna),
    stack: o.stack as string[] | undefined,
    tamanho: o.tamanho as NovoCard['tamanho'],
    projetoId: o.projetoId as string | null | undefined
  }
}

function lerEdicao(valor: unknown): EdicaoCard {
  const o = objeto(valor)
  const edicao: EdicaoCard = {}
  if ('titulo' in o) edicao.titulo = o.titulo as string
  if ('descricao' in o) edicao.descricao = o.descricao as string
  if ('criterios' in o) edicao.criterios = o.criterios as string
  if ('passagem' in o) edicao.passagem = o.passagem as string
  if ('stack' in o) edicao.stack = o.stack as string[]
  if ('tamanho' in o) edicao.tamanho = o.tamanho as EdicaoCard['tamanho']
  if ('projetoId' in o) edicao.projetoId = o.projetoId as string | null
  return edicao
}

function lerConfigProjeto(valor: unknown): ConfigProjeto {
  const o = objeto(valor)
  const config: ConfigProjeto = {}
  if ('modoPermissao' in o) config.modoPermissao = o.modoPermissao as ConfigProjeto['modoPermissao']
  if ('worktree' in o) config.worktree = o.worktree as boolean
  if ('checkpointsMax' in o) config.checkpointsMax = o.checkpointsMax as number
  return config
}

function paraTodas(canal: string, ...args: unknown[]): void {
  for (const wc of webContents.getAllWebContents()) {
    if (!wc.isDestroyed() && wc.getType() === 'window') wc.send(canal, ...args)
  }
}

export function registrarIpcKanban(): void {
  const handle = <T>(canal: string, trabalho: (...args: unknown[]) => T): void => {
    ipcMain.handle(canal, (event, ...args: unknown[]) => {
      assertTrustedSender(event)
      return trabalho(...args)
    })
  }

  handle(IPC.kanbanListar, (): Card[] => listarCards())
  handle(IPC.kanbanLer, (id): CardDetalhe | null => lerCard(idCard(id)))
  handle(IPC.kanbanCriar, (novo): Card => criarCard(lerNovoCard(novo), 'voce'))
  handle(IPC.kanbanEditar, (id, edicao): Card => editarCard(idCard(id), lerEdicao(edicao), 'voce'))
  handle(IPC.kanbanMover, (id, destino, indice): void => {
    if (typeof indice !== 'number') throw new ErroKanban('Posição inválida')
    moverCard(idCard(id), coluna(destino), indice, 'voce')
  })
  handle(IPC.kanbanComentar, (id, texto): void => comentarCard(idCard(id), texto, 'voce'))
  handle(IPC.kanbanSubtarefaCriar, (id, titulo): void => {
    criarSubtarefa(idCard(id), titulo, 'voce')
  })
  handle(IPC.kanbanSubtarefaMarcar, (subtarefaId, feita): void => marcarSubtarefa(subtarefaId, feita, 'voce'))
  handle(IPC.kanbanSubtarefaRemover, (subtarefaId): void => removerSubtarefa(subtarefaId))
  handle(IPC.kanbanExcluir, (id): void => excluirCard(idCard(id)))
  handle(IPC.kanbanRemoverWorktree, (id): Promise<void> => removerWorktree(idCard(id)))
  handle(IPC.kanbanRegistro, (): EventoComCard[] => registroRecente())
  handle(IPC.diarioDia, (data): Promise<DiaDeTrabalho> => diaDeTrabalho(data))
  handle(IPC.metricasLer, (recorte): MetricasSprint => lerMetricas(lerRecorte(recorte)))
  handle(IPC.metricasNovoSprint, (novo, valor): MetricasSprint => {
    const recorte = lerRecorte(valor)
    novoSprint(novo, recorte)
    return lerMetricas(recorte)
  })

  handle(IPC.projetosListar, (): Projeto[] => listarProjetos())
  ipcMain.handle(IPC.projetosAdicionar, async (event): Promise<Projeto | null> => {
    assertTrustedSender(event)
    // Quem escolhe a pasta é o seletor do Windows, nunca um caminho vindo do renderer.
    const janela = BrowserWindow.fromWebContents(event.sender)
    const opcoes = { title: 'Escolha a pasta do projeto', properties: ['openDirectory' as const] }
    const escolha = janela ? await dialog.showOpenDialog(janela, opcoes) : await dialog.showOpenDialog(opcoes)
    const [pasta] = escolha.filePaths
    return escolha.canceled || !pasta ? null : adicionarProjeto(pasta)
  })
  handle(IPC.projetosRemover, (id): void => removerProjeto(id))
  handle(IPC.projetosConfigurar, (id, config): Projeto => configurarProjeto(id, lerConfigProjeto(config)))

  handle(IPC.perfisListar, (): PerfilConta[] => listarPerfis())
  handle(IPC.perfisRemover, (id): void => removerPerfil(id))
  ipcMain.handle(IPC.perfisCriar, async (event, nome: unknown, pastaExistente: unknown): Promise<PerfilConta | null> => {
    assertTrustedSender(event)
    // Como nos projetos, o caminho nunca vem do renderer: ou é o padrão
    // calculado aqui, ou o que a pessoa escolheu no seletor do Windows.
    if (pastaExistente !== true) return criarPerfil(nome, pastaPadraoDoPerfil(String(nome ?? '')))
    const janela = BrowserWindow.fromWebContents(event.sender)
    const opcoes = { title: 'Escolha a pasta de configuração do Claude Code', properties: ['openDirectory' as const] }
    const escolha = janela ? await dialog.showOpenDialog(janela, opcoes) : await dialog.showOpenDialog(opcoes)
    const [pasta] = escolha.filePaths
    return escolha.canceled || !pasta ? null : criarPerfil(nome, pasta)
  })

  handle(IPC.automacoesListar, (): Automacao[] => listarAutomacoes())
  handle(IPC.automacoesCriar, (nova): Automacao => criarAutomacao(nova))
  handle(IPC.automacoesLigar, (id, ligada): void => ligarAutomacao(id, ligada))
  handle(IPC.automacoesEditar, (id, nova): Automacao => editarAutomacao(id, nova))
  handle(IPC.automacoesRemover, (id): void => removerAutomacao(id))
  handle(IPC.automacoesDisparos, (): Disparo[] => listarDisparos())
  handle(IPC.automacoesConfirmar, (id): Promise<void> => confirmarDisparo(id))
  handle(IPC.automacoesRecusar, (id): void => recusarDisparo(id))

  handle(IPC.iaListar, (): SessaoIa[] => listarSessoes())
  handle(IPC.iaLimites, (): UsoDaConta[] => limitesPorConta())
  handle(IPC.historicoListar, (): ConversaAntiga[] => listarConversas())
  handle(IPC.historicoEsquecer, (id): void => esquecerConversa(id))
  handle(IPC.evolucaoResumo, (): ResumoEvolucao => resumoEvolucao())
  ipcMain.handle(IPC.evolucaoExportar, async (event): Promise<string | null> => {
    assertTrustedSender(event)
    // O destino vem do seletor e o conteúdo é montado aqui: o renderer não escreve arquivo.
    const janela = BrowserWindow.fromWebContents(event.sender)
    const opcoes = {
      title: 'Salvar evidências',
      defaultPath: join(app.getPath('documents'), `evolucao-${new Date().toISOString().slice(0, 10)}.md`),
      filters: [{ name: 'Markdown', extensions: ['md'] }]
    }
    const escolha = janela ? await dialog.showSaveDialog(janela, opcoes) : await dialog.showSaveDialog(opcoes)
    if (escolha.canceled || !escolha.filePath) return null
    await writeFile(escolha.filePath, evolucaoEmMarkdown(resumoEvolucao()), 'utf8')
    return escolha.filePath
  })
  handle(IPC.checkpointsListar, (projetoId): Promise<LinhaDoTempo> => linhaDoTempo(projetoId))
  handle(IPC.checkpointsCriar, (projetoId, descricao): Promise<Checkpoint> => checkpointManual(projetoId, descricao))
  handle(IPC.checkpointsVoltar, (id): Promise<ResultadoVolta> => voltarAoCheckpoint(id))
  handle(IPC.checkpointsIniciarGit, (projetoId): Promise<void> => iniciarGitNoProjeto(projetoId))
  // Revisão: só a janela que abriu o terminal lê e age nele.
  const comDono = <T>(canal: string, trabalho: (dono: number, ...args: unknown[]) => Promise<T>): void => {
    ipcMain.handle(canal, (event, ...args: unknown[]) => {
      assertTrustedSender(event)
      return trabalho(event.sender.id, ...args)
    })
  }
  // Prints no terminal: a pasta e o processo saem da aba, que só a janela dona usa.
  comDono(IPC.imagensColar, (dono, id): Promise<ImagemNoTerminal | null> => colarImagem(id, dono))
  comDono(IPC.imagensSoltar, (dono, id, caminho): Promise<ImagemNoTerminal> => soltarImagem(id, dono, caminho))
  comDono(IPC.imagensDescartar, async (dono, id, caminho): Promise<void> => descartarImagem(id, dono, caminho))
  setTimeout(limparPrintsAoAbrir, 10_000)
  comDono(IPC.revisaoLer, (dono, id): Promise<RevisaoTarefa> => lerRevisao(id, dono))
  comDono(IPC.revisaoMarcarInicio, (dono, id): Promise<void> => marcarInicio(id, dono))
  comDono(IPC.revisaoAprovar, (dono, id, caminhos, mensagem): Promise<{ commit: string }> => aprovar(id, dono, caminhos, mensagem))
  comDono(IPC.revisaoDesfazer, (dono, id): Promise<ResultadoVolta> => desfazer(id, dono))
  avisosRevisao.on('pronta', ({ terminalId, dono }: { terminalId: number; dono: number }) => {
    const destino = webContents.fromId(dono)
    if (destino && !destino.isDestroyed()) destino.send(IPC.revisaoPronta, terminalId)
  })
  mudancasIa.on('fim-tarefa', (terminalId: number) => {
    // A aba é lida já: ela pode fechar enquanto o git confere as mudanças.
    const aba = abaDoAviso(terminalId)
    void aoTerminarTarefa(terminalId)
      .catch(() => false)
      .then((mudou) => aba && avisarDaAba(aba, 'terminou', mudou ? 'pronta-com-mudancas' : 'pronta'))
  })
  mudancasIa.on('aviso', ({ terminalId, tipo, motivo }: { terminalId: number; tipo: TipoAviso; motivo: MotivoAviso }) => {
    const aba = abaDoAviso(terminalId)
    if (aba) avisarDaAba(aba, tipo, motivo)
  })
  // Card andou sem ser pela pessoa (IA, bot): vale aviso.
  mudancas.on('movido', (m: { cardId: string; para: string; autor: string }) => {
    if (m.autor !== 'voce') avisarCardMovido(m.cardId, m.para)
  })
  handle(IPC.avisosConfigurar, (config): void => configurarAvisos(lerConfigAvisos(config)))
  ipcMain.on(IPC.avisosTela, (event, valor: unknown) => {
    try {
      assertTrustedSender(event)
    } catch {
      return
    }
    const o = typeof valor === 'object' && valor !== null ? (valor as Record<string, unknown>) : {}
    const terminal = typeof o.terminalVisivel === 'number' && Number.isInteger(o.terminalVisivel) ? o.terminalVisivel : null
    informarTela({ terminalVisivel: terminal, modoFoco: o.modoFoco === true })
  })

  handle(IPC.promptsListar, (projetoId): Prompt[] => listarPrompts(projetoId))
  handle(IPC.promptsCriar, (novo): Prompt => criarPrompt(novo))
  handle(IPC.promptsEditar, (id, novo): Prompt => editarPrompt(id, novo))
  handle(IPC.promptsRemover, (id): void => removerPrompt(id))
  handle(IPC.promptsRestaurar, (): number => restaurarIniciais())
  // Arquivos de prompts: o caminho vem sempre do seletor do Windows e quem lê e escreve é o main.
  ipcMain.handle(IPC.promptsImportar, async (event, projetoId: unknown): Promise<ResultadoImportacao | null> => {
    assertTrustedSender(event)
    const janela = BrowserWindow.fromWebContents(event.sender)
    const opcoes = {
      title: 'Importar prompts',
      properties: ['openFile' as const],
      filters: [{ name: 'Prompts da Bigorna', extensions: ['json'] }]
    }
    const escolha = janela ? await dialog.showOpenDialog(janela, opcoes) : await dialog.showOpenDialog(opcoes)
    const [arquivo] = escolha.filePaths
    if (escolha.canceled || !arquivo) return null
    if ((await stat(arquivo)).size > LIMITES_PROMPT.arquivo) throw new ErroKanban('O arquivo passa de 2 MB')
    let lidos
    try {
      lidos = lerArquivoPrompts(await readFile(arquivo, 'utf8'))
    } catch (erro) {
      throw new ErroKanban(erro instanceof Error ? erro.message : 'Não deu para ler o arquivo')
    }
    return importarPrompts(lidos, projetoId)
  })
  ipcMain.handle(IPC.promptsExportar, async (event, ids: unknown): Promise<string | null> => {
    assertTrustedSender(event)
    const prompts = promptsPorId(ids)
    if (prompts.length === 0) throw new ErroKanban('Escolha ao menos um prompt para exportar')
    const janela = BrowserWindow.fromWebContents(event.sender)
    const opcoes = {
      title: 'Exportar prompts',
      defaultPath: join(app.getPath('documents'), 'prompts-bigorna.json'),
      filters: [{ name: 'Prompts da Bigorna', extensions: ['json'] }]
    }
    const escolha = janela ? await dialog.showSaveDialog(janela, opcoes) : await dialog.showSaveDialog(opcoes)
    if (escolha.canceled || !escolha.filePath) return null
    await writeFile(escolha.filePath, `${JSON.stringify(paraArquivo(prompts), null, 2)}\n`, 'utf8')
    return escolha.filePath
  })

  handle(IPC.evalsListar, (): EvalResumo[] => listarEvals())
  handle(IPC.evalsLer, (id): EvalDetalhe | null => lerEval(id))
  handle(IPC.evalsLicoes, (): Licao[] => listarLicoes())
  handle(IPC.evalsConfig, (): ConfigEvals => configEvals())
  handle(IPC.evalsConfigurar, (config): ConfigEvals => configurarEvals(config))
  handle(IPC.evalsRevisar, (id, parecer): void => revisarEval(id, parecer))
  handle(IPC.evalsReavaliar, (id): void => reavaliarEval(id))
  handle(IPC.evalsRemoverLicao, (id): void => removerLicao(id))

  handle(IPC.contextoLer, (projetoId): ContextoProjeto => lerContexto(projetoId))
  handle(IPC.contextoSalvar, (projetoId, caminho, conteudo): void => salvarContexto(projetoId, caminho, conteudo))

  mudancas.on('cards', () => paraTodas(IPC.kanbanMudou))
  mudancas.on('projetos', () => paraTodas(IPC.projetosMudou))
  mudancas.on('perfis', () => paraTodas(IPC.perfisMudou))
  mudancas.on('automacoes', () => paraTodas(IPC.automacoesMudou))
  mudancas.on('historico', () => paraTodas(IPC.historicoMudou))
  mudancas.on('checkpoints', () => paraTodas(IPC.checkpointsMudou))
  mudancas.on('evals', () => paraTodas(IPC.evalsMudou))
  mudancas.on('prompts', () => paraTodas(IPC.promptsMudou))
  // Disparo de agente aprovado: a janela abre uma aba nova do card para ele.
  mudancas.on('automacao-abrir', (aba: AbaDeDisparo) => paraTodas(IPC.automacoesAbrirTerminal, aba))
  iniciarAutomacoes()
  mudancasIa.on('sessoes', (sessoes: SessaoIa[]) => paraTodas(IPC.iaMudou, sessoes))
}
