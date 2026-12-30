import { contextBridge, ipcRenderer, webUtils, type IpcRendererEvent } from 'electron'
import { IPC, type AbaDeDisparo, type BigornaApi, type DestinoAviso, type Desinscrever, type EstadoAtualizacao, type EstadoConta, type EstadoPrevia, type SessaoIa } from '../shared/api'

/** Ouvinte sem argumentos: o objeto do evento nunca chega ao renderer. */
function ouvir(canal: string, ouvinte: () => void): Desinscrever {
  const repassar = (): void => ouvinte()
  ipcRenderer.on(canal, repassar)
  return () => ipcRenderer.removeListener(canal, repassar)
}

// Expõe só funções específicas. Nunca expor ipcRenderer inteiro, e os
// ouvintes nunca recebem o objeto do evento (ele carrega o ipcRenderer).
const api: BigornaApi = {
  getAppInfo: () => ipcRenderer.invoke(IPC.appInfo),
  servidorLocal: () => ipcRenderer.invoke(IPC.servidorLocal),
  aparencia: (aparencia) => ipcRenderer.invoke(IPC.aparencia, aparencia),
  terminal: {
    abrir: (tamanho, cardId, perfilId, projetoId) => ipcRenderer.invoke(IPC.terminalAbrir, tamanho, cardId, perfilId, projetoId),
    retomar: (tamanho, conversaId) => ipcRenderer.invoke(IPC.terminalRetomar, tamanho, conversaId),
    escrever: (id, dados) => ipcRenderer.send(IPC.terminalEscrever, id, dados),
    redimensionar: (id, tamanho) => ipcRenderer.send(IPC.terminalRedimensionar, id, tamanho),
    fechar: (id) => ipcRenderer.send(IPC.terminalFechar, id),
    abrirClaude: (id, disparoId) => ipcRenderer.send(IPC.terminalAbrirClaude, id, disparoId),
    aoReceber: (ouvinte) => {
      const repassar = (_evento: IpcRendererEvent, id: number, dados: string): void =>
        ouvinte(id, dados)
      ipcRenderer.on(IPC.terminalDados, repassar)
      return () => ipcRenderer.removeListener(IPC.terminalDados, repassar)
    },
    aoSair: (ouvinte) => {
      const repassar = (_evento: IpcRendererEvent, id: number, codigo: number): void =>
        ouvinte(id, codigo)
      ipcRenderer.on(IPC.terminalSaiu, repassar)
      return () => ipcRenderer.removeListener(IPC.terminalSaiu, repassar)
    },
    // Com sandbox, File.path não existe mais: o caminho só sai por aqui, e só
    // de um File que a própria pessoa arrastou para a janela.
    caminhoDoArquivo: (arquivo) => {
      try {
        return webUtils.getPathForFile(arquivo)
      } catch {
        return ''
      }
    }
  },
  historico: {
    listar: () => ipcRenderer.invoke(IPC.historicoListar),
    esquecer: (id) => ipcRenderer.invoke(IPC.historicoEsquecer, id),
    aoMudar: (ouvinte) => ouvir(IPC.historicoMudou, ouvinte)
  },
  kanban: {
    listar: () => ipcRenderer.invoke(IPC.kanbanListar),
    ler: (id) => ipcRenderer.invoke(IPC.kanbanLer, id),
    criar: (novo) => ipcRenderer.invoke(IPC.kanbanCriar, novo),
    editar: (id, edicao) => ipcRenderer.invoke(IPC.kanbanEditar, id, edicao),
    mover: (id, coluna, indice) => ipcRenderer.invoke(IPC.kanbanMover, id, coluna, indice),
    comentar: (id, texto) => ipcRenderer.invoke(IPC.kanbanComentar, id, texto),
    criarSubtarefa: (id, titulo) => ipcRenderer.invoke(IPC.kanbanSubtarefaCriar, id, titulo),
    marcarSubtarefa: (subtarefaId, feita) => ipcRenderer.invoke(IPC.kanbanSubtarefaMarcar, subtarefaId, feita),
    removerSubtarefa: (subtarefaId) => ipcRenderer.invoke(IPC.kanbanSubtarefaRemover, subtarefaId),
    excluir: (id) => ipcRenderer.invoke(IPC.kanbanExcluir, id),
    removerWorktree: (id) => ipcRenderer.invoke(IPC.kanbanRemoverWorktree, id),
    registro: () => ipcRenderer.invoke(IPC.kanbanRegistro),
    aoMudar: (ouvinte) => ouvir(IPC.kanbanMudou, ouvinte)
  },
  projetos: {
    listar: () => ipcRenderer.invoke(IPC.projetosListar),
    adicionar: () => ipcRenderer.invoke(IPC.projetosAdicionar),
    remover: (id) => ipcRenderer.invoke(IPC.projetosRemover, id),
    configurar: (id, config) => ipcRenderer.invoke(IPC.projetosConfigurar, id, config),
    aoMudar: (ouvinte) => ouvir(IPC.projetosMudou, ouvinte)
  },
  ia: {
    listar: () => ipcRenderer.invoke(IPC.iaListar),
    limites: () => ipcRenderer.invoke(IPC.iaLimites),
    aoMudar: (ouvinte) => {
      const repassar = (_evento: IpcRendererEvent, sessoes: SessaoIa[]): void => ouvinte(sessoes)
      ipcRenderer.on(IPC.iaMudou, repassar)
      return () => ipcRenderer.removeListener(IPC.iaMudou, repassar)
    }
  },
  evolucao: {
    resumo: () => ipcRenderer.invoke(IPC.evolucaoResumo),
    exportar: () => ipcRenderer.invoke(IPC.evolucaoExportar)
  },
  contexto: {
    ler: (projetoId) => ipcRenderer.invoke(IPC.contextoLer, projetoId),
    salvar: (projetoId, caminho, conteudo) => ipcRenderer.invoke(IPC.contextoSalvar, projetoId, caminho, conteudo)
  },
  diario: {
    dia: (data) => ipcRenderer.invoke(IPC.diarioDia, data)
  },
  perfis: {
    listar: () => ipcRenderer.invoke(IPC.perfisListar),
    criar: (nome, pastaExistente) => ipcRenderer.invoke(IPC.perfisCriar, nome, pastaExistente),
    remover: (id) => ipcRenderer.invoke(IPC.perfisRemover, id),
    aoMudar: (ouvinte) => ouvir(IPC.perfisMudou, ouvinte)
  },
  previa: {
    abrir: (url) => ipcRenderer.invoke(IPC.previaAbrir, url),
    posicionar: (retangulo) => ipcRenderer.send(IPC.previaPosicionar, retangulo),
    recarregar: () => ipcRenderer.invoke(IPC.previaRecarregar),
    fechar: () => ipcRenderer.invoke(IPC.previaFechar),
    aoMudar: (ouvinte) => {
      const repassar = (_evento: IpcRendererEvent, estado: EstadoPrevia): void => ouvinte(estado)
      ipcRenderer.on(IPC.previaEstado, repassar)
      return () => ipcRenderer.removeListener(IPC.previaEstado, repassar)
    }
  },
  metricas: {
    ler: (recorte) => ipcRenderer.invoke(IPC.metricasLer, recorte),
    novoSprint: (novo, recorte) => ipcRenderer.invoke(IPC.metricasNovoSprint, novo, recorte)
  },
  conta: {
    ler: () => ipcRenderer.invoke(IPC.contaLer),
    entrar: () => ipcRenderer.invoke(IPC.contaEntrar),
    cancelar: () => ipcRenderer.invoke(IPC.contaCancelar),
    sair: () => ipcRenderer.invoke(IPC.contaSair),
    salvarPerfil: (nome, visivel) => ipcRenderer.invoke(IPC.contaSalvarPerfil, nome, visivel),
    apagar: () => ipcRenderer.invoke(IPC.contaApagar),
    concluirBoasVindas: () => ipcRenderer.invoke(IPC.contaConcluirBoasVindas),
    ranking: () => ipcRenderer.invoke(IPC.contaRanking),
    aoMudar: (ouvinte) => {
      const repassar = (_evento: IpcRendererEvent, estado: EstadoConta): void => ouvinte(estado)
      ipcRenderer.on(IPC.contaMudou, repassar)
      return () => ipcRenderer.removeListener(IPC.contaMudou, repassar)
    }
  },
  automacoes: {
    listar: () => ipcRenderer.invoke(IPC.automacoesListar),
    criar: (nova) => ipcRenderer.invoke(IPC.automacoesCriar, nova),
    ligar: (id, ligada) => ipcRenderer.invoke(IPC.automacoesLigar, id, ligada),
    editar: (id, nova) => ipcRenderer.invoke(IPC.automacoesEditar, id, nova),
    remover: (id) => ipcRenderer.invoke(IPC.automacoesRemover, id),
    disparos: () => ipcRenderer.invoke(IPC.automacoesDisparos),
    confirmar: (disparoId) => ipcRenderer.invoke(IPC.automacoesConfirmar, disparoId),
    recusar: (disparoId) => ipcRenderer.invoke(IPC.automacoesRecusar, disparoId),
    aoMudar: (ouvinte) => ouvir(IPC.automacoesMudou, ouvinte),
    aoAbrirTerminal: (ouvinte) => {
      const repassar = (_evento: IpcRendererEvent, aba: AbaDeDisparo): void => ouvinte(aba)
      ipcRenderer.on(IPC.automacoesAbrirTerminal, repassar)
      return () => ipcRenderer.removeListener(IPC.automacoesAbrirTerminal, repassar)
    }
  },
  checkpoints: {
    listar: (projetoId) => ipcRenderer.invoke(IPC.checkpointsListar, projetoId),
    criar: (projetoId, descricao) => ipcRenderer.invoke(IPC.checkpointsCriar, projetoId, descricao),
    voltar: (checkpointId) => ipcRenderer.invoke(IPC.checkpointsVoltar, checkpointId),
    iniciarGit: (projetoId) => ipcRenderer.invoke(IPC.checkpointsIniciarGit, projetoId),
    aoMudar: (ouvinte) => ouvir(IPC.checkpointsMudou, ouvinte)
  },
  imagens: {
    colar: (terminalId) => ipcRenderer.invoke(IPC.imagensColar, terminalId),
    soltar: (terminalId, caminho) => ipcRenderer.invoke(IPC.imagensSoltar, terminalId, caminho),
    descartar: (terminalId, caminho) => ipcRenderer.invoke(IPC.imagensDescartar, terminalId, caminho)
  },
  evals: {
    listar: () => ipcRenderer.invoke(IPC.evalsListar),
    ler: (id) => ipcRenderer.invoke(IPC.evalsLer, id),
    licoes: () => ipcRenderer.invoke(IPC.evalsLicoes),
    config: () => ipcRenderer.invoke(IPC.evalsConfig),
    configurar: (config) => ipcRenderer.invoke(IPC.evalsConfigurar, config),
    revisar: (id, parecer) => ipcRenderer.invoke(IPC.evalsRevisar, id, parecer),
    reavaliar: (id) => ipcRenderer.invoke(IPC.evalsReavaliar, id),
    removerLicao: (id) => ipcRenderer.invoke(IPC.evalsRemoverLicao, id),
    aoMudar: (ouvinte) => ouvir(IPC.evalsMudou, ouvinte)
  },
  prompts: {
    listar: (projetoId) => ipcRenderer.invoke(IPC.promptsListar, projetoId),
    criar: (novo) => ipcRenderer.invoke(IPC.promptsCriar, novo),
    editar: (id, novo) => ipcRenderer.invoke(IPC.promptsEditar, id, novo),
    remover: (id) => ipcRenderer.invoke(IPC.promptsRemover, id),
    importar: (projetoId) => ipcRenderer.invoke(IPC.promptsImportar, projetoId),
    exportar: (ids) => ipcRenderer.invoke(IPC.promptsExportar, ids),
    restaurarIniciais: () => ipcRenderer.invoke(IPC.promptsRestaurar),
    aoMudar: (ouvinte) => ouvir(IPC.promptsMudou, ouvinte)
  },
  avisos: {
    configurar: (config) => ipcRenderer.invoke(IPC.avisosConfigurar, config),
    informarTela: (tela) => ipcRenderer.send(IPC.avisosTela, tela),
    aoAbrir: (ouvinte) => {
      const repassar = (_evento: IpcRendererEvent, destino: DestinoAviso): void => ouvinte(destino)
      ipcRenderer.on(IPC.avisosAbrir, repassar)
      return () => ipcRenderer.removeListener(IPC.avisosAbrir, repassar)
    }
  },
  revisao: {
    ler: (terminalId) => ipcRenderer.invoke(IPC.revisaoLer, terminalId),
    marcarInicio: (terminalId) => ipcRenderer.invoke(IPC.revisaoMarcarInicio, terminalId),
    aprovar: (terminalId, caminhos, mensagem) => ipcRenderer.invoke(IPC.revisaoAprovar, terminalId, caminhos, mensagem),
    desfazer: (terminalId) => ipcRenderer.invoke(IPC.revisaoDesfazer, terminalId),
    aoFicarPronta: (ouvinte) => {
      const repassar = (_evento: IpcRendererEvent, terminalId: number): void => ouvinte(terminalId)
      ipcRenderer.on(IPC.revisaoPronta, repassar)
      return () => ipcRenderer.removeListener(IPC.revisaoPronta, repassar)
    }
  },
  atualizacao: {
    ler: () => ipcRenderer.invoke(IPC.atualizacaoLer),
    procurar: () => ipcRenderer.invoke(IPC.atualizacaoProcurar),
    instalar: () => ipcRenderer.invoke(IPC.atualizacaoInstalar),
    aoMudar: (ouvinte) => {
      const repassar = (_evento: IpcRendererEvent, estado: EstadoAtualizacao): void => ouvinte(estado)
      ipcRenderer.on(IPC.atualizacaoMudou, repassar)
      return () => ipcRenderer.removeListener(IPC.atualizacaoMudou, repassar)
    }
  }
}

contextBridge.exposeInMainWorld('bigorna', api)
