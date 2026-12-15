/**
 * Contrato da ponte entre o renderer e o processo principal.
 * Tudo que o renderer pode pedir ao main passa por aqui. Adicionar um canal
 * novo exige: tipo aqui, handler validado no main e exposição no preload.
 */
export interface AppInfo {
  name: string
  version: string
  platform: string
}

/* ───────────────────────── Kanban ───────────────────────── */

export const COLUNAS = ['A fazer', 'Em progresso', 'Em revisão', 'Feito'] as const
export type Coluna = (typeof COLUNAS)[number]

export const TAMANHOS = ['P', 'M', 'G'] as const
export type Tamanho = (typeof TAMANHOS)[number]

export interface Card {
  id: string
  titulo: string
  descricao: string
  /** Critérios de aceite, um por linha. */
  criterios: string
  /**
   * Passagem de contexto: objetivo, decisões, arquivos mexidos, o que falta.
   * Mora no app, não na conversa, para outra sessão ou conta continuar o card.
   */
  passagem: string
  coluna: Coluna
  stack: string[]
  tamanho: Tamanho
  projetoId: string | null
  /** Pasta do git worktree do card, quando o projeto usa um por card. */
  worktree: string | null
  /** Perfil de conta da última sessão aberta no card (null = Padrão). */
  perfilId: string | null
  ordem: number
  criadoEm: string
  atualizadoEm: string
  concluidoEm: string | null
}

export interface Subtarefa {
  id: number
  cardId: string
  titulo: string
  feita: boolean
}

export type TipoEvento =
  | 'criado'
  | 'editado'
  | 'movido'
  | 'comentario'
  | 'progresso'
  | 'subtarefa'
  | 'comando'
  | 'arquivo'
  | 'sessao'

export type Autor = 'voce' | 'ia' | 'sistema'

/** Linha do tempo do card: tudo que aconteceu com ele, de quem quer que seja. */
export interface EventoCard {
  id: number
  cardId: string
  tipo: TipoEvento
  autor: Autor
  texto: string
  criadoEm: string
  /** Perfil de conta da sessão que gerou o evento, quando veio da IA ou do sistema. */
  perfil: string | null
}

/** Evento com o card a que pertence: para o registro de segurança e o diário. */
export interface EventoComCard extends EventoCard {
  tituloCard: string
  colunaCard: Coluna
}

export interface CardDetalhe {
  card: Card
  subtarefas: Subtarefa[]
  eventos: EventoCard[]
}

export interface NovoCard {
  titulo: string
  descricao?: string
  criterios?: string
  coluna?: Coluna
  stack?: string[]
  tamanho?: Tamanho
  projetoId?: string | null
}

export interface EdicaoCard {
  titulo?: string
  descricao?: string
  criterios?: string
  passagem?: string
  stack?: string[]
  tamanho?: Tamanho
  projetoId?: string | null
}

/** Limites que o main impõe a tudo que chega sobre cards (do renderer ou do MCP). */
export const LIMITES_CARD = {
  titulo: 200,
  descricao: 20_000,
  criterios: 10_000,
  passagem: 20_000,
  comentario: 10_000,
  subtarefa: 300,
  stackItens: 12,
  stackItem: 40
} as const

export interface KanbanApi {
  listar: () => Promise<Card[]>
  ler: (id: string) => Promise<CardDetalhe | null>
  criar: (novo: NovoCard) => Promise<Card>
  editar: (id: string, edicao: EdicaoCard) => Promise<Card>
  mover: (id: string, coluna: Coluna, indice: number) => Promise<void>
  comentar: (id: string, texto: string) => Promise<void>
  criarSubtarefa: (id: string, titulo: string) => Promise<void>
  marcarSubtarefa: (subtarefaId: number, feita: boolean) => Promise<void>
  removerSubtarefa: (subtarefaId: number) => Promise<void>
  excluir: (id: string) => Promise<void>
  /** Tira o worktree do card. O git recusa se houver mudança não commitada; a branch fica. */
  removerWorktree: (id: string) => Promise<void>
  /** O que a IA e o sistema fizeram em todos os cards, do mais recente ao mais antigo. */
  registro: () => Promise<EventoComCard[]>
  /** Avisa quando qualquer card muda (pelo app ou pela IA). */
  aoMudar: (ouvinte: () => void) => Desinscrever
}

/** Quantos eventos o registro de segurança mostra. */
export const LIMITE_REGISTRO = 300

/**
 * Ferramentas do MCP da Bigorna que o Claude Code usa sem perguntar: só leitura.
 * Todo o resto (mover, comentar, criar) pede a sua aprovação.
 */
export const FERRAMENTAS_PRE_LIBERADAS = ['listar_cards', 'ler_card', 'contexto_do_card'] as const

/* ───────────────────────── Diário ───────────────────────── */

export interface CommitDoDia {
  projeto: string
  hash: string
  assunto: string
  em: string
}

/** Tudo que aconteceu num dia, para o diário de bordo e o rascunho da daily. */
export interface DiaDeTrabalho {
  /** AAAA-MM-DD, no fuso desta máquina. */
  data: string
  eventos: EventoComCard[]
  /** Seus commits do dia (autor = user.email do git), em todas as branches. */
  commits: CommitDoDia[]
  /** Projetos onde o git não respondeu (pasta sem repositório, git ausente). */
  semGit: string[]
}

export interface DiarioApi {
  dia: (data: string) => Promise<DiaDeTrabalho>
}

export const FORMATO_DATA = /^\d{4}-\d{2}-\d{2}$/

/* ───────────────────────── Projetos ───────────────────────── */

/**
 * Modos de permissão que a Bigorna oferece. De propósito, nenhum que pule
 * perguntas de comando (bypassPermissions, auto, dontAsk): quem quiser isso
 * liga no próprio Claude Code, sabendo o que faz.
 */
export const MODOS_PERMISSAO = ['default', 'plan', 'acceptEdits'] as const
export type ModoPermissao = (typeof MODOS_PERMISSAO)[number]

/** Pasta de código onde o Claude Code abre quando o card é deste projeto. */
export interface Projeto {
  id: string
  nome: string
  pasta: string
  /** Modo com que o Claude Code abre nos cards deste projeto. */
  modoPermissao: ModoPermissao
  /** Se cada card ganha um git worktree próprio ao começar. */
  worktree: boolean
}

export interface ConfigProjeto {
  modoPermissao?: ModoPermissao
  worktree?: boolean
}

export interface ProjetosApi {
  listar: () => Promise<Projeto[]>
  /** O main abre o seletor de pasta do Windows; o renderer nunca manda um caminho. */
  adicionar: () => Promise<Projeto | null>
  remover: (id: string) => Promise<void>
  configurar: (id: string, config: ConfigProjeto) => Promise<Projeto>
  aoMudar: (ouvinte: () => void) => Desinscrever
}

/* ───────────────────────── Perfis de conta ───────────────────────── */

/**
 * Uma conta do Claude Code: só o nome e a pasta de configuração
 * (CLAUDE_CONFIG_DIR). O login mora nessa pasta, feito pelo próprio Claude
 * Code; a Bigorna nunca abre o que há dentro dela.
 */
export interface PerfilConta {
  id: string
  nome: string
  pasta: string
}

/** Sem perfil escolhido, o Claude Code usa a configuração normal do usuário. */
export const PERFIL_PADRAO = 'Padrão'

export const LIMITE_NOME_PERFIL = 40

export interface PerfisApi {
  listar: () => Promise<PerfilConta[]>
  /** Pasta nova em ~/.claude-<nome>, ou uma existente escolhida no seletor do Windows. */
  criar: (nome: string, pastaExistente: boolean) => Promise<PerfilConta | null>
  /** Tira da Bigorna; a pasta e o login continuam no disco. */
  remover: (id: string) => Promise<void>
  aoMudar: (ouvinte: () => void) => Desinscrever
}

/* ───────────────────────── Sessões de IA ───────────────────────── */

export type EstadoIa = 'trabalhando' | 'esperando' | 'terminou'

/** Uso de uma janela de limite da conta (5 horas ou 7 dias). */
export interface LimiteIa {
  /** De 0 a 100. */
  pct: number
  renovaEm: string | null
}

/**
 * Números da status line do Claude Code. Tudo estimativa: o custo é calculado
 * no cliente a preço de tabela, e os limites são da conta inteira.
 */
export interface UsoIa {
  modelo: string | null
  contextoPct: number | null
  custoUsd: number | null
  /** Só para planos Pro, Max e Ultra, e só depois da primeira resposta. */
  limite5h: LimiteIa | null
  limite7d: LimiteIa | null
  em: string
}

/** Status de um Claude Code aberto pela Bigorna, vindo dos hooks e da status line dele. */
export interface SessaoIa {
  terminalId: number
  cardId: string | null
  estado: EstadoIa
  desde: string
  uso: UsoIa | null
  /** Nome do perfil de conta da sessão. */
  perfil: string
}

export interface IaApi {
  listar: () => Promise<SessaoIa[]>
  aoMudar: (ouvinte: (sessoes: SessaoIa[]) => void) => Desinscrever
}

/* ───────────────────────── Contexto da IA ───────────────────────── */

/** Um arquivo de contexto do Claude Code dentro do projeto. */
export interface ArquivoContexto {
  /** Caminho relativo à pasta do projeto, sempre com barras normais. */
  caminho: string
  conteudo: string
  existe: boolean
}

/** O que a Bigorna achou no projeto para sugerir Stack e Comandos. */
export interface DeteccaoProjeto {
  stack: string[]
  /** Comandos prontos, como "npm run build". */
  comandos: string[]
}

/** Servidor MCP configurado fora do projeto (usuário ou local), só para mostrar. */
export interface McpDeFora {
  nome: string
  escopo: 'usuario' | 'local'
  tipo: string
  /** Comando com argumentos, ou URL sem query nem usuário. Nunca env nem headers. */
  alvo: string
}

/** Liga e desliga dos servidores do .mcp.json guardados pelo próprio Claude Code. */
export interface AprovacoesMcp {
  ligados: string[]
  desligados: string[]
}

export interface ContextoProjeto {
  projeto: Projeto
  /** CLAUDE.md, .claude/CLAUDE.md e CLAUDE.local.md, existindo ou não. */
  principais: ArquivoContexto[]
  regras: ArquivoContexto[]
  agentes: ArquivoContexto[]
  deteccao: DeteccaoProjeto
  /** .mcp.json da raiz: servidores do projeto, que vão para o Git. */
  mcp: ArquivoContexto
  /** .claude/settings.local.json: onde a Bigorna liga e desliga os servidores do projeto. */
  configLocal: ArquivoContexto
  /** .claude/settings.json: só leitura aqui, é do time. */
  configCompartilhada: ArquivoContexto
  mcpsDeFora: McpDeFora[]
  aprovacoesLocais: AprovacoesMcp
}

/** Chaves do settings.local.json que a Bigorna pode mudar. Qualquer outra é recusada. */
export const CHAVES_MCP_CONFIG = ['enableAllProjectMcpServers', 'enabledMcpjsonServers', 'disabledMcpjsonServers'] as const

export const NOME_MCP = /^[A-Za-z0-9_-]{1,64}$/

export const LIMITES_CONTEXTO = {
  /** Contexto maior que isso já é problema de contexto, não de editor. */
  bytesPorArquivo: 256 * 1024,
  nomeArquivo: /^[a-z0-9][a-z0-9-]{0,63}$/
} as const

export interface ContextoApi {
  ler: (projetoId: string) => Promise<ContextoProjeto>
  /** Só caminhos de contexto conhecidos; o main recusa qualquer outro. */
  salvar: (projetoId: string, caminho: string, conteudo: string) => Promise<void>
}

/* ───────────────────────── Evolução ───────────────────────── */

/** Um card forjado e o que ele diz sobre como você trabalhou. */
export interface Evidencia {
  cardId: string
  titulo: string
  stack: string[]
  tamanho: Tamanho
  xp: number
  concluidoEm: string
  comCriterios: boolean
  comPlano: boolean
  comIa: boolean
  comProgresso: boolean
}

export interface ResumoEvolucao {
  xpTotal: number
  porStack: { stack: string; xp: number; cards: number }[]
  /** Cards forjados por semana, da mais antiga (8 semanas atrás) até esta. */
  semanas: number[]
  evidencias: Evidencia[]
}

export interface EvolucaoApi {
  resumo: () => Promise<ResumoEvolucao>
}

/* ───────────────────────── Terminal ───────────────────────── */

/** Tamanho do terminal em células, medido pelo xterm.js no renderer. */
export interface TamanhoTerminal {
  cols: number
  rows: number
}

/** Sessão de terminal aberta pelo main. O renderer nunca escolhe o executável. */
export interface SessaoTerminal {
  id: number
  /** Nome amigável do shell, para a aba (ex.: "PowerShell 7"). */
  shell: string
  /** Pasta onde o shell abriu (a do projeto do card, ou a do usuário). */
  pasta: string
}

export type Desinscrever = () => void

export interface TerminalApi {
  /**
   * Com cardId, o shell abre na pasta do projeto do card e sabe de qual card é.
   * perfilId: undefined usa o último perfil do card; null, o Padrão.
   */
  abrir: (tamanho: TamanhoTerminal, cardId?: string, perfilId?: string | null) => Promise<SessaoTerminal>
  escrever: (id: number, dados: string) => void
  redimensionar: (id: number, tamanho: TamanhoTerminal) => void
  fechar: (id: number) => void
  /** Pede ao main que rode o Claude Code na sessão, já ligado ao MCP e aos hooks. */
  abrirClaude: (id: number) => void
  aoReceber: (ouvinte: (id: number, dados: string) => void) => Desinscrever
  aoSair: (ouvinte: (id: number, codigo: number) => void) => Desinscrever
}

export interface ServidorLocalInfo {
  ativo: boolean
  /** Só host e porta; o token nunca sai do main. */
  endereco: string | null
}

export interface Aparencia {
  tema: 'escuro' | 'claro'
  mica: boolean
}

export interface BigornaApi {
  getAppInfo: () => Promise<AppInfo>
  /** Barra de título no tema e Mica ligada ou não. Devolve se a Mica pegou (Windows 11). */
  aparencia: (aparencia: Aparencia) => Promise<{ mica: boolean }>
  servidorLocal: () => Promise<ServidorLocalInfo>
  terminal: TerminalApi
  kanban: KanbanApi
  projetos: ProjetosApi
  ia: IaApi
  evolucao: EvolucaoApi
  contexto: ContextoApi
  diario: DiarioApi
  perfis: PerfisApi
}

/** Nomes dos canais de IPC permitidos. Nenhum outro é exposto. */
export const IPC = {
  appInfo: 'app:info',
  servidorLocal: 'app:servidor-local',
  aparencia: 'app:aparencia',
  terminalAbrir: 'terminal:abrir',
  terminalEscrever: 'terminal:escrever',
  terminalRedimensionar: 'terminal:redimensionar',
  terminalFechar: 'terminal:fechar',
  terminalAbrirClaude: 'terminal:abrir-claude',
  kanbanListar: 'kanban:listar',
  kanbanLer: 'kanban:ler',
  kanbanCriar: 'kanban:criar',
  kanbanEditar: 'kanban:editar',
  kanbanMover: 'kanban:mover',
  kanbanComentar: 'kanban:comentar',
  kanbanSubtarefaCriar: 'kanban:subtarefa-criar',
  kanbanSubtarefaMarcar: 'kanban:subtarefa-marcar',
  kanbanSubtarefaRemover: 'kanban:subtarefa-remover',
  kanbanExcluir: 'kanban:excluir',
  kanbanRemoverWorktree: 'kanban:remover-worktree',
  kanbanRegistro: 'kanban:registro',
  diarioDia: 'diario:dia',
  perfisListar: 'perfis:listar',
  perfisCriar: 'perfis:criar',
  perfisRemover: 'perfis:remover',
  perfisMudou: 'perfis:mudou',
  projetosListar: 'projetos:listar',
  projetosAdicionar: 'projetos:adicionar',
  projetosRemover: 'projetos:remover',
  projetosConfigurar: 'projetos:configurar',
  iaListar: 'ia:listar',
  evolucaoResumo: 'evolucao:resumo',
  contextoLer: 'contexto:ler',
  contextoSalvar: 'contexto:salvar',
  // main → renderer
  terminalDados: 'terminal:dados',
  terminalSaiu: 'terminal:saiu',
  kanbanMudou: 'kanban:mudou',
  projetosMudou: 'projetos:mudou',
  iaMudou: 'ia:mudou'
} as const

/** Limites que o main impõe a tudo que chega do renderer. */
export const LIMITES_TERMINAL = {
  colsMin: 2,
  colsMax: 500,
  rowsMin: 1,
  rowsMax: 300,
  /** Uma colagem grande ainda cabe; um despejo sem fim, não. */
  bytesPorEscrita: 256 * 1024,
  sessoesPorJanela: 8
} as const
