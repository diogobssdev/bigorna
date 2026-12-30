import type { ArquivoDiff } from './diff'
import type { EvalsApi } from './evals'
import type { NovoPrompt, Prompt } from './prompts'
import type { CliDaAba } from './clisImagem'
import type { ConfigAvisos, TipoAviso } from './notificacoes'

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
  /** Checkpoint do início da última tarefa da IA no card (para voltar a ele). */
  checkpointId: number | null
  /** Commit feito ao aprovar a revisão. */
  commitAprovado: string | null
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
 * Modos de permissão que a Bigorna oferece. No automático, um classificador do
 * próprio Claude Code barra o que parece perigoso em vez de perguntar a cada
 * passo. De propósito, nenhum que desligue a conferência (bypassPermissions,
 * dontAsk): quem quiser isso liga no próprio Claude Code, sabendo o que faz.
 */
export const MODOS_PERMISSAO = ['auto', 'default', 'plan', 'acceptEdits'] as const
export type ModoPermissao = (typeof MODOS_PERMISSAO)[number]
/** Com que modo abre um projeto novo e a aba sem projeto. */
export const MODO_PADRAO: ModoPermissao = 'auto'

/** Pasta de código onde o Claude Code abre quando o card é deste projeto. */
export interface Projeto {
  id: string
  nome: string
  pasta: string
  /** Modo com que o Claude Code abre nos cards deste projeto. */
  modoPermissao: ModoPermissao
  /** Se cada card ganha um git worktree próprio ao começar. */
  worktree: boolean
  /** Quantos checkpoints ficam guardados neste projeto. */
  checkpointsMax: number
}

export interface ConfigProjeto {
  modoPermissao?: ModoPermissao
  worktree?: boolean
  checkpointsMax?: number
}

/* ───────────────────────── Checkpoints ───────────────────────── */

/**
 * Por que o checkpoint existe: começo de uma tarefa da IA, pedido seu, a
 * segurança tirada logo antes de voltar a outro, ou a nova referência depois
 * de aprovar arquivos na revisão.
 */
export type OrigemCheckpoint = 'tarefa' | 'manual' | 'antes-de-voltar' | 'aprovado'

export interface Checkpoint {
  id: number
  projetoId: string
  /** Raiz do repositório (a do projeto, ou o worktree do card). */
  pasta: string
  cardId: string | null
  tituloCard: string | null
  /** Commit guardado em refs/bigorna/checkpoints/. */
  commit: string
  /** Onde a branch estava (null num repositório sem commits). */
  head: string | null
  origem: OrigemCheckpoint
  descricao: string
  criadoEm: string
  /** Arquivos que mudaram depois dele (null quando não deu para contar). */
  mudadosDepois: number | null
}

export interface LinhaDoTempo {
  projetoId: string
  /** sem-git: a pasta não é repositório; sem-pasta: a pasta sumiu do disco. */
  estado: 'ok' | 'sem-git' | 'sem-pasta'
  pasta: string
  checkpoints: Checkpoint[]
  /** Quantos ficam guardados; os mais antigos são apagados sozinhos. */
  maximo: number
}

export interface ResultadoVolta {
  restaurados: number
  apagados: number
  /** Checkpoint do estado de logo antes de voltar: voltar para ele desfaz a volta. */
  seguranca: Checkpoint
  /** A branch andou depois do checkpoint (commits ficam; só os arquivos voltaram). */
  commitsDepois: boolean
}

export const LIMITES_CHECKPOINT = {
  descricao: 200,
  maximo: [5, 500] as const,
  padrao: 50
} as const

export interface CheckpointsApi {
  listar: (projetoId: string) => Promise<LinhaDoTempo>
  /** Checkpoint feito à mão, na pasta do projeto. */
  criar: (projetoId: string, descricao: string) => Promise<Checkpoint>
  /** Salva o estado atual e deixa os arquivos como no checkpoint. Quem chama pede confirmação antes. */
  voltar: (checkpointId: number) => Promise<ResultadoVolta>
  /** git init na pasta do projeto. Quem chama pede confirmação antes. */
  iniciarGit: (projetoId: string) => Promise<void>
  aoMudar: (ouvinte: () => void) => Desinscrever
}

export interface ImagemNoTerminal {
  /** Onde a imagem está no disco (o print salvo, ou o arquivo que a pessoa soltou). */
  caminho: string
  /** PNG pequeno em data URL, para a miniatura. */
  miniatura: string
  largura: number
  altura: number
  /** Print criado pela Bigorna (descartar apaga o arquivo); false para arquivo solto. */
  temporario: boolean
  /** CLI de IA que está rodando na aba, se houver. */
  cli: CliDaAba | null
}

export interface ImagensApi {
  /** Salva a imagem da área de transferência na pasta da aba. null = não tinha imagem. */
  colar: (terminalId: number) => Promise<ImagemNoTerminal | null>
  /** Imagem arrastada para o terminal (caminho de `terminal.caminhoDoArquivo`). */
  soltar: (terminalId: number, caminho: string) => Promise<ImagemNoTerminal>
  /** Tira a miniatura; se era um print da Bigorna, apaga o arquivo. */
  descartar: (terminalId: number, caminho: string) => Promise<void>
}

/** Para onde o clique numa notificação leva. */
export interface DestinoAviso {
  terminalId: number | null
  cardId: string | null
  /** Clicou em "Abrir revisão". */
  revisao: boolean
}

export interface AvisosApi {
  /** Preferências de notificação (guardadas no renderer); o main confere antes de usar. */
  configurar: (config: ConfigAvisos) => Promise<void>
  /** O que está na tela agora: não avisa o que a pessoa já vê. */
  informarTela: (tela: { terminalVisivel: number | null; modoFoco: boolean }) => void
  /** Clicou numa notificação: abrir a aba, o card ou a revisão. */
  aoAbrir: (ouvinte: (destino: DestinoAviso) => void) => Desinscrever
}

/** O que o pop-up da Bigorna mostra: só o texto já pronto, sem ids nem caminhos. */
export interface AvisoNaTela {
  tipo: TipoAviso
  titulo: string
  linha: string
  projeto: string | null
  quantidade: number
  /** Mostra o botão "Abrir revisão". */
  revisao: boolean
  /** Toca o som curto (o toast fica mudo para não tocar dois). */
  som: boolean
}

/** abrir/revisao levam à tarefa; fechar some; segurar/soltar pausam o sumiço com o mouse em cima. */
export const ACOES_AVISO = ['abrir', 'revisao', 'fechar', 'segurar', 'soltar'] as const
export type AcaoAviso = (typeof ACOES_AVISO)[number]

/** A ponte da página do pop-up: só isto, nada do resto da Bigorna. */
export interface AvisoFlutuanteApi {
  aoMostrar: (ouvinte: (aviso: AvisoNaTela) => void) => Desinscrever
  agir: (acao: AcaoAviso) => void
}

export interface ResultadoImportacao {
  importados: number
  /** Iguais (nome e texto) a um que já estava: ficaram de fora. */
  repetidos: number
  /** Entraram sem atalho porque a tecla já tinha dono. */
  semAtalho: number
}

export interface PromptsApi {
  /** Globais e os do projeto; sem projeto, só os globais. */
  listar: (projetoId: string | null) => Promise<Prompt[]>
  criar: (novo: NovoPrompt) => Promise<Prompt>
  editar: (id: string, novo: NovoPrompt) => Promise<Prompt>
  remover: (id: string) => Promise<void>
  /** O main abre o seletor do Windows e lê o arquivo; null = cancelado. */
  importar: (projetoId: string | null) => Promise<ResultadoImportacao | null>
  /** O main abre o seletor para salvar e escreve o arquivo; devolve o caminho ou null. */
  exportar: (ids: string[]) => Promise<string | null>
  /** Põe de volta os do pacote inicial que foram apagados; devolve quantos voltaram. */
  restaurarIniciais: () => Promise<number>
  aoMudar: (ouvinte: () => void) => Desinscrever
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

/* ───────────────────────── Automações ───────────────────────── */

/** Quem moveu o card, para a condição "se" da regra. */
export const QUEM_MOVEU = ['qualquer', 'voce', 'ia'] as const
export type QuemMoveu = (typeof QUEM_MOVEU)[number]

/**
 * Quando o bot age. "movido": um card chegou numa coluna. "horario": todo dia
 * (ou só nos dias úteis) num horário, com o app aberto. "abrir-projeto": a
 * primeira vez no dia que um terminal abre na pasta do projeto.
 */
export const GATILHOS = ['horario', 'abrir-projeto', 'movido'] as const
export type Gatilho = (typeof GATILHOS)[number]

/**
 * O que o bot faz. "tarefas": manda as tarefas do Sprint (notificação do
 * Windows e recado no app). "agente": abre o Claude Code pedindo um subagente
 * do projeto. "comando": abre um terminal na pasta do projeto e roda o
 * comando, sempre com o seu sim. "comentar": escreve no card (só ao mover).
 */
export const ACOES_AUTOMACAO = ['tarefas', 'agente', 'comando', 'comentar'] as const
export type AcaoAutomacao = (typeof ACOES_AUTOMACAO)[number]

/** Ícones que um bot pode usar (nomes do componente Icon). */
export const ICONES_BOT = ['raio', 'robo', 'relogio', 'mensagem', 'terminal', 'escudo', 'sprint', 'check', 'evolucao'] as const
export type IconeBot = (typeof ICONES_BOT)[number]

export interface Automacao {
  id: string
  nome: string
  icone: IconeBot
  ligada: boolean
  gatilho: Gatilho
  /** movido: a coluna de chegada. */
  coluna: Coluna | null
  /** horario: "HH:MM", no relógio da máquina. */
  hora: string | null
  /** horario: só de segunda a sexta. */
  diasUteis: boolean
  /** Só este projeto (null = qualquer). No horário, é onde o agente ou o comando rodam. */
  projetoId: string | null
  /** movido: por quem. */
  quem: QuemMoveu
  acao: AcaoAutomacao
  /** Agente (nome do arquivo), comando (uma linha) ou texto do comentário. Vazio em "tarefas". */
  alvo: string
  /** Pede o seu sim antes de cada execução. Comando pede sempre. */
  confirmar: boolean
  limiteDia: number
  /** Execuções hoje, para mostrar perto do limite. */
  hoje: number
  /** O último disparo, para o card do bot. */
  ultimo: { estado: EstadoDisparo; criadoEm: string; detalhe: string } | null
}

export type NovaAutomacao = Omit<Automacao, 'id' | 'ligada' | 'hoje' | 'ultimo'>

export type EstadoDisparo = 'pendente' | 'executado' | 'recusado' | 'limite' | 'erro'

export interface Disparo {
  id: number
  automacaoId: string
  nomeAutomacao: string
  /** Card que disparou (gatilho "movido"); null nos outros. */
  cardId: string | null
  tituloCard: string | null
  projetoId: string | null
  estado: EstadoDisparo
  detalhe: string
  /** Texto que o bot mandou (ação "tarefas") ou o comando que ele roda. */
  mensagem: string
  criadoEm: string
}

export const LIMITES_AUTOMACAO = {
  nome: 80,
  comentario: 2_000,
  comando: 300,
  limiteDia: [1, 50] as const,
  /** Quantos disparos o registro mostra. */
  registro: 200
} as const

export const FORMATO_HORA = /^([01]\d|2[0-3]):[0-5]\d$/

/** Aba que o main pede para um disparo aprovado: do card, ou do projeto quando não há card. */
export interface AbaDeDisparo {
  disparoId: number
  cardId: string | null
  projetoId: string | null
  /** "agente" abre o Claude Code; "comando" só roda o comando no shell. */
  tipo: 'agente' | 'comando'
}

export interface AutomacoesApi {
  listar: () => Promise<Automacao[]>
  criar: (nova: NovaAutomacao) => Promise<Automacao>
  editar: (id: string, nova: NovaAutomacao) => Promise<Automacao>
  ligar: (id: string, ligada: boolean) => Promise<void>
  remover: (id: string) => Promise<void>
  disparos: () => Promise<Disparo[]>
  /** Responde a um disparo pendente. */
  confirmar: (disparoId: number) => Promise<void>
  recusar: (disparoId: number) => Promise<void>
  aoMudar: (ouvinte: () => void) => Desinscrever
  /** O main pede uma aba nova para rodar o agente ou o comando de um disparo. */
  aoAbrirTerminal: (ouvinte: (aba: AbaDeDisparo) => void) => Desinscrever
}

/* ───────────────────────── Revisão da tarefa ───────────────────────── */

/**
 * O que a IA mudou numa aba desde o checkpoint do início da tarefa.
 * sem-base: a aba ainda não tem checkpoint de início (a tarefa começou fora
 * da Bigorna, ou noutra CLI); sem-git: a pasta não é repositório.
 */
export interface RevisaoTarefa {
  terminalId: number
  estado: 'ok' | 'sem-base' | 'sem-git' | 'sem-projeto'
  cardId: string | null
  tituloCard: string | null
  projetoId: string | null
  checkpoint: Checkpoint | null
  arquivos: ArquivoDiff[]
  resumo: string
  mensagemSugerida: string
  /** O diff passou do limite: arquivos grandes vieram sem o conteúdo. */
  cortado: boolean
  /** Algo já foi aprovado nesta tarefa (desfazer então não volta o card para A fazer). */
  jaAprovou: boolean
}

export const LIMITES_REVISAO = {
  mensagem: 2_000,
  ajuste: 4_000,
  arquivos: 2_000
} as const

export interface RevisaoApi {
  ler: (terminalId: number) => Promise<RevisaoTarefa>
  /** Começa a tarefa agora: guarda o checkpoint de início desta aba. */
  marcarInicio: (terminalId: number) => Promise<void>
  /**
   * Commita os arquivos escolhidos (null = todos) com a mensagem. O card vai
   * para Feito e guarda o commit e o checkpoint.
   */
  aprovar: (terminalId: number, caminhos: string[] | null, mensagem: string) => Promise<{ commit: string }>
  /** Volta ao checkpoint do início (o estado de agora vira um checkpoint antes). O card volta para A fazer. */
  desfazer: (terminalId: number) => Promise<ResultadoVolta>
  /** A IA terminou uma tarefa numa aba desta janela e há mudança para revisar. */
  aoFicarPronta: (ouvinte: (terminalId: number) => void) => Desinscrever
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

/**
 * Última leitura dos limites de uma conta. Fica guardada: o número continua
 * à vista depois que a sessão fecha, com a hora em que foi lido.
 */
export interface UsoDaConta {
  /** Nome do perfil de conta. */
  perfil: string
  limite5h: LimiteIa | null
  limite7d: LimiteIa | null
  em: string
}

export interface IaApi {
  listar: () => Promise<SessaoIa[]>
  /** Limites por conta, da leitura mais recente à mais antiga. Muda junto com aoMudar. */
  limites: () => Promise<UsoDaConta[]>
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

/**
 * Matriz júnior → pleno: cada critério é algo observável nos seus cards,
 * medido sobre os cards forjados. "sem-dados" quando a amostra é pequena
 * demais para dizer qualquer coisa.
 */
export type EixoMatriz = 'tecnica' | 'autonomia' | 'qualidade' | 'colaboracao'
export type EstadoCriterio = 'atingido' | 'caminho' | 'sem-dados'

export interface CriterioMatriz {
  id: string
  /** O comportamento observável, como uma frase sobre você. */
  texto: string
  /** Como a Bigorna mede, para você conferir. */
  como: string
  valor: number
  meta: number
  unidade: '%' | 'cards' | 'stacks' | 'semanas'
  estado: EstadoCriterio
  /** Cards que contam a favor (os mais recentes primeiro, no máximo 8). */
  evidencias: string[]
}

export interface EixoDaMatriz {
  id: EixoMatriz
  nome: string
  descricao: string
  criterios: CriterioMatriz[]
}

/** XP acumulado logo depois de cada card forjado, do mais antigo ao mais novo. */
export interface PontoXp {
  data: string
  xp: number
  cardId: string
}

/** Um eixo do radar: quanto das metas de pleno você já cobre (0 a 1). */
export interface EixoRadar {
  id: EixoMatriz
  nome: string
  /** null quando nenhum critério do eixo tem amostra suficiente: sem dado não é zero. */
  agora: number | null
  /** O mesmo, contando só o que estava forjado há 30 dias. */
  antes: number | null
}

/** Conquista observável na trilha, com a data em que aconteceu. */
export interface Marco {
  id: string
  titulo: string
  descricao: string
  valor: number
  meta: number
  /** Quando foi atingido (o card que fechou a conta), ou null. */
  atingidoEm: string | null
  /** XP acumulado naquele momento, para pôr o marco na trilha. */
  xpNoMarco: number | null
}

export interface ResumoEvolucao {
  linhaXp: PontoXp[]
  radar: EixoRadar[]
  marcos: Marco[]
  matriz: EixoDaMatriz[]
  xpTotal: number
  porStack: { stack: string; xp: number; cards: number }[]
  /** Cards forjados por semana, da mais antiga (8 semanas atrás) até esta. */
  semanas: number[]
  evidencias: Evidencia[]
}

export interface EvolucaoApi {
  resumo: () => Promise<ResumoEvolucao>
  /**
   * Salva a matriz e as evidências em Markdown, num arquivo escolhido no
   * seletor do Windows. O texto é montado no main. Devolve o caminho, ou null se cancelado.
   */
  exportar: () => Promise<string | null>
}

/* ───────────────────────── Prévia ───────────────────────── */

/** Onde desenhar a prévia, em pixels da janela (o main confere e limita). */
export interface RetanguloPrevia {
  x: number
  y: number
  largura: number
  altura: number
}

export interface EstadoPrevia {
  url: string
  titulo: string
  carregando: boolean
  erro: string | null
}

/** Prévia do servidor local ao lado do terminal (desenho em docs/seguranca-previa.md). */
export interface PreviaApi {
  /**
   * http em localhost, 127.0.0.1 ou [::1], ou um arquivo do disco (caminho
   * absoluto ou file:///); o main recusa o resto.
   */
  abrir: (url: string) => Promise<void>
  /** null esconde (outra tela, painel por cima). */
  posicionar: (retangulo: RetanguloPrevia | null) => void
  recarregar: () => Promise<void>
  fechar: () => Promise<void>
  aoMudar: (ouvinte: (estado: EstadoPrevia) => void) => Desinscrever
}

/* ───────────────────────── Métricas do Sprint ───────────────────────── */

/** Pontos do burndown por tamanho do card. */
export const PONTOS_TAMANHO: Record<Tamanho, number> = { P: 1, M: 2, G: 3 }

/** De quais cards é o quadro: todos, os de um projeto (id), ou os sem projeto (null). */
export const TODOS_OS_PROJETOS = 'todos'
export type RecorteSprint = string | null

/** Durações que o "Novo sprint" oferece, em dias. */
export const DURACOES_SPRINT = [7, 14, 21, 28] as const

export interface Sprint {
  /** "padrao" quando nenhum sprint foi criado: semana atual mais a próxima. */
  id: string
  nome: string
  /** Dias locais, AAAA-MM-DD; o fim conta. */
  inicio: string
  fim: string
  /** De qual projeto é o ciclo; null é o geral, que vale para quem não tem um próprio. */
  projetoId: string | null
}

export interface NovoSprint {
  nome: string
  duracaoDias: number
}

export interface DiaMetrica {
  dia: string
  criados: number
  criadosIa: number
  forjados: number
  /** Cards em Em progresso ou Em revisão no fim do dia. */
  emAndamento: number
}

export interface SemanaMetrica extends DiaMetrica {
  /** Segunda-feira da semana. */
  inicio: string
}

export interface TempoNaColuna {
  coluna: Coluna
  /** Média em horas das passagens que já terminaram (o card saiu da coluna). */
  mediaHoras: number | null
  amostras: number
}

export interface PontoBurndown {
  dia: string
  /** Pontos ainda abertos no fim do dia (null nos dias que não chegaram). */
  restante: number | null
  /** Pontos de todos os cards do sprint até aquele dia (sobe quando entra card novo). */
  escopo: number | null
  ideal: number
}

export interface OrigemCard {
  id: string
  titulo: string
  coluna: Coluna
  tamanho: Tamanho
  autor: Autor
  criadoEm: string
}

export interface MetricasSprint {
  sprint: Sprint
  hoje: string
  dias: DiaMetrica[]
  semanas: SemanaMetrica[]
  tempoPorColuna: TempoNaColuna[]
  /** Cards do sprint e quem criou cada um. */
  cards: OrigemCard[]
  burndown: PontoBurndown[]
  resumo: {
    criadosSemana: number
    forjadosSemana: number
    emAndamento: number
    /** Fração dos cards do sprint criados pela IA (0 a 1). */
    fracaoIa: number
    pontosTotal: number
    pontosRestantes: number
  }
}

export const LIMITES_SPRINT = { nome: 60 } as const

export interface MetricasApi {
  ler: (recorte: RecorteSprint) => Promise<MetricasSprint>
  /** Num projeto, o sprint é só dele; nos outros recortes, é o geral. */
  novoSprint: (novo: NovoSprint, recorte: RecorteSprint) => Promise<MetricasSprint>
}

/* ───────────────────────── Conta e ranking ───────────────────────── */

/**
 * indisponivel: esta versão saiu sem servidor configurado. fora: sem login.
 * entrando: esperando o navegador. dentro: com login.
 */
export type FaseConta = 'indisponivel' | 'fora' | 'entrando' | 'dentro'

export interface EstadoConta {
  fase: FaseConta
  /** Nome no ranking; null antes de carregar ou sem login. */
  nome: string | null
  /** Só com true o nome e o XP vão para o ranking. */
  visivel: boolean
  /** Primeira abertura da Bigorna: mostrar a tela de boas-vindas com o login. */
  boasVindas: boolean
  /** Última falha ao falar com o servidor, em texto para a tela. */
  erro: string | null
}

export interface LinhaRanking {
  posicao: number
  nome: string
  xp: number
  cards: number
  voce: boolean
}

export const LIMITES_CONTA = { nomeMin: 2, nomeMax: 30 } as const

export interface ContaApi {
  ler: () => Promise<EstadoConta>
  /** Abre o GitHub no navegador do sistema e espera a volta. */
  entrar: () => Promise<void>
  cancelar: () => Promise<void>
  /** Tira o login desta máquina. Cards, projetos e XP locais ficam como estão. */
  sair: () => Promise<void>
  salvarPerfil: (nome: string, visivel: boolean) => Promise<void>
  /** Apaga a conta e a linha do ranking no servidor. Os dados locais ficam. */
  apagar: () => Promise<void>
  /** Fecha a tela de boas-vindas para sempre. */
  concluirBoasVindas: () => Promise<void>
  /** Os 100 primeiros e, se estiver fora deles, a sua linha. */
  ranking: () => Promise<LinhaRanking[]>
  aoMudar: (ouvinte: (estado: EstadoConta) => void) => Desinscrever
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
   * Sem card, projetoId abre o shell na pasta do projeto (lida do banco no main).
   */
  abrir: (tamanho: TamanhoTerminal, cardId?: string, perfilId?: string | null, projetoId?: string) => Promise<SessaoTerminal>
  /**
   * Abre um shell para retomar uma conversa antiga do Claude Code: pasta,
   * card e perfil saem do histórico no main, não do renderer.
   */
  retomar: (tamanho: TamanhoTerminal, sessaoClaudeId: string) => Promise<SessaoTerminal>
  escrever: (id: number, dados: string) => void
  redimensionar: (id: number, tamanho: TamanhoTerminal) => void
  fechar: (id: number) => void
  /**
   * Pede ao main que rode o Claude Code na sessão, já ligado ao MCP e aos hooks.
   * Com disparoId, o pedido inicial é o da automação (montado no main).
   */
  abrirClaude: (id: number, disparoId?: number) => void
  aoReceber: (ouvinte: (id: number, dados: string) => void) => Desinscrever
  aoSair: (ouvinte: (id: number, codigo: number) => void) => Desinscrever
  /** Caminho no disco de um arquivo arrastado para a janela ("" se não vier do disco). */
  caminhoDoArquivo: (arquivo: File) => string
}

/** Conversa do Claude Code aberta pela Bigorna, guardada para retomar depois. */
export interface ConversaAntiga {
  /** session_id do Claude Code (UUID). */
  id: string
  /** Primeiro pedido da conversa, encurtado. */
  titulo: string
  cardId: string | null
  /** Perfil de conta da conversa (null = Padrão). */
  perfilId: string | null
  perfil: string
  pasta: string
  iniciadaEm: string
  atualizadaEm: string
  custoUsd: number | null
  /** Aberta agora em alguma aba. */
  aberta: boolean
}

export interface HistoricoApi {
  listar: () => Promise<ConversaAntiga[]>
  /** Tira da lista; a conversa continua no Claude Code (claude --resume). */
  esquecer: (id: string) => Promise<void>
  aoMudar: (ouvinte: () => void) => Desinscrever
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

/** Onde está a atualização do app. `indisponivel` no npm run dev. */
export type FaseAtualizacao = 'indisponivel' | 'parada' | 'procurando' | 'em-dia' | 'baixando' | 'pronta' | 'erro'

export interface EstadoAtualizacao {
  fase: FaseAtualizacao
  /** Versão nova, quando há uma. */
  versao?: string
  /** 0 a 100, durante o download. */
  progresso?: number
  erro?: string
}

export interface AtualizacaoApi {
  ler: () => Promise<EstadoAtualizacao>
  /** Procura no GitHub Releases; se houver versão nova, ela baixa sozinha. */
  procurar: () => Promise<void>
  /** Fecha o app, instala a versão baixada e abre de novo. */
  instalar: () => Promise<void>
  aoMudar: (ouvinte: (estado: EstadoAtualizacao) => void) => Desinscrever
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
  automacoes: AutomacoesApi
  previa: PreviaApi
  historico: HistoricoApi
  metricas: MetricasApi
  atualizacao: AtualizacaoApi
  checkpoints: CheckpointsApi
  revisao: RevisaoApi
  prompts: PromptsApi
  imagens: ImagensApi
  avisos: AvisosApi
  conta: ContaApi
  evals: EvalsApi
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
  terminalRetomar: 'terminal:retomar',
  historicoListar: 'historico:listar',
  historicoEsquecer: 'historico:esquecer',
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
  automacoesListar: 'automacoes:listar',
  automacoesCriar: 'automacoes:criar',
  automacoesLigar: 'automacoes:ligar',
  automacoesEditar: 'automacoes:editar',
  automacoesRemover: 'automacoes:remover',
  automacoesDisparos: 'automacoes:disparos',
  automacoesConfirmar: 'automacoes:confirmar',
  automacoesRecusar: 'automacoes:recusar',
  automacoesMudou: 'automacoes:mudou',
  automacoesAbrirTerminal: 'automacoes:abrir-terminal',
  projetosListar: 'projetos:listar',
  projetosAdicionar: 'projetos:adicionar',
  projetosRemover: 'projetos:remover',
  projetosConfigurar: 'projetos:configurar',
  iaListar: 'ia:listar',
  iaLimites: 'ia:limites',
  evolucaoResumo: 'evolucao:resumo',
  evolucaoExportar: 'evolucao:exportar',
  metricasLer: 'metricas:ler',
  metricasNovoSprint: 'metricas:novo-sprint',
  contaLer: 'conta:ler',
  contaEntrar: 'conta:entrar',
  contaCancelar: 'conta:cancelar',
  contaSair: 'conta:sair',
  contaSalvarPerfil: 'conta:salvar-perfil',
  contaApagar: 'conta:apagar',
  contaConcluirBoasVindas: 'conta:concluir-boas-vindas',
  contaRanking: 'conta:ranking',
  previaAbrir: 'previa:abrir',
  previaPosicionar: 'previa:posicionar',
  previaRecarregar: 'previa:recarregar',
  previaFechar: 'previa:fechar',
  previaEstado: 'previa:estado',
  contextoLer: 'contexto:ler',
  contextoSalvar: 'contexto:salvar',
  atualizacaoLer: 'atualizacao:ler',
  atualizacaoProcurar: 'atualizacao:procurar',
  atualizacaoInstalar: 'atualizacao:instalar',
  checkpointsListar: 'checkpoints:listar',
  checkpointsCriar: 'checkpoints:criar',
  checkpointsVoltar: 'checkpoints:voltar',
  checkpointsIniciarGit: 'checkpoints:iniciar-git',
  revisaoLer: 'revisao:ler',
  revisaoMarcarInicio: 'revisao:marcar-inicio',
  revisaoAprovar: 'revisao:aprovar',
  revisaoDesfazer: 'revisao:desfazer',
  imagensColar: 'imagens:colar',
  imagensSoltar: 'imagens:soltar',
  imagensDescartar: 'imagens:descartar',
  avisosConfigurar: 'avisos:configurar',
  avisosTela: 'avisos:tela',
  avisoAgir: 'aviso:agir',
  evalsListar: 'evals:listar',
  evalsLer: 'evals:ler',
  evalsLicoes: 'evals:licoes',
  evalsConfig: 'evals:config',
  evalsConfigurar: 'evals:configurar',
  evalsRevisar: 'evals:revisar',
  evalsReavaliar: 'evals:reavaliar',
  evalsRemoverLicao: 'evals:remover-licao',
  promptsListar: 'prompts:listar',
  promptsCriar: 'prompts:criar',
  promptsEditar: 'prompts:editar',
  promptsRemover: 'prompts:remover',
  promptsImportar: 'prompts:importar',
  promptsExportar: 'prompts:exportar',
  promptsRestaurar: 'prompts:restaurar',
  // main → renderer
  checkpointsMudou: 'checkpoints:mudou',
  revisaoPronta: 'revisao:pronta',
  evalsMudou: 'evals:mudou',
  promptsMudou: 'prompts:mudou',
  terminalDados: 'terminal:dados',
  terminalSaiu: 'terminal:saiu',
  kanbanMudou: 'kanban:mudou',
  projetosMudou: 'projetos:mudou',
  iaMudou: 'ia:mudou',
  contaMudou: 'conta:mudou',
  historicoMudou: 'historico:mudou',
  atualizacaoMudou: 'atualizacao:mudou',
  avisosAbrir: 'avisos:abrir',
  avisoMostrar: 'aviso:mostrar'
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
