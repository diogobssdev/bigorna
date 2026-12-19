/**
 * Regras das notificações: o que vira aviso, quando ele aparece e o texto.
 * Puro (sem Electron) para testar. O texto nunca carrega o que a CLI mandou
 * (o `message` do Claude pode trazer o comando): só frases fixas, o título
 * do card (escrito por quem usa) e o nome do projeto.
 */

export const TIPOS_AVISO = ['esperando', 'terminou', 'card', 'erro'] as const
export type TipoAviso = (typeof TIPOS_AVISO)[number]

export const ROTULO_TIPO_AVISO: Record<TipoAviso, string> = {
  esperando: 'A IA esperando você (permissão ou pergunta)',
  terminou: 'Tarefa terminada',
  card: 'Card mudou de coluna sem ser por você',
  erro: 'Erro que parou a sessão'
}

/** O que exatamente aconteceu, dentro do tipo. Chaves fixas: viram texto aqui. */
export type MotivoAviso =
  | 'permissao'
  | 'pergunta'
  | 'limite-voltou'
  | 'pronta'
  | 'pronta-com-mudancas'
  | 'movido'
  | 'limite'
  | 'login'
  | 'conta'
  | 'servidor'
  | 'resposta-longa'
  | 'recusado'
  | 'desconhecido'
  | 'terminal-fechou'

export interface Aviso {
  tipo: TipoAviso
  motivo: MotivoAviso
  /** Aba do terminal da tarefa, quando houver (é para lá que o clique leva). */
  terminalId: number | null
  cardId: string | null
  cardTitulo: string | null
  projeto: string | null
  /** Coluna nova, no aviso de card. */
  coluna?: string
  /** Código de saída, no aviso de terminal que fechou. */
  codigo?: number
}

export interface ConfigAvisos {
  tipos: Record<TipoAviso, boolean>
  /** Notificação do Windows (central de notificações). */
  nativo: boolean
  /** Pop-up da Bigorna no canto da tela, no tema ativo. */
  flutuante: boolean
  som: boolean
  /** O modo foco (pomodoro) também silencia. */
  silenciarNoFoco: boolean
  /** Silenciar da Bigorna: até quando (ms desde 1970); 0 = não silenciado. */
  silenciadoAte: number
}

export const CONFIG_AVISOS_PADRAO: ConfigAvisos = {
  tipos: { esperando: true, terminou: true, card: true, erro: true },
  nativo: true,
  flutuante: false,
  som: false,
  silenciarNoFoco: true,
  silenciadoAte: 0
}

/** O que o app está mostrando agora, contado pelo renderer. */
export interface ContextoAvisos {
  janelaEmFoco: boolean
  /** Sessão do terminal que está na tela (aba ativa na tela Terminal), ou null. */
  terminalVisivel: number | null
  modoFoco: boolean
  agora: number
}

/* ───────────── de onde vêm ───────────── */

/**
 * `notification_type` do hook Notification do Claude Code → motivo. Só os que
 * deixam o trabalho parado esperando a pessoa; o resto (login, idle_prompt,
 * que repete o Stop um minuto depois) não vira aviso.
 */
export function motivoDoNotification(tipo: unknown): MotivoAviso | null {
  switch (tipo) {
    case 'permission_prompt':
      return 'permissao'
    case 'elicitation_dialog':
    case 'elicitation_url_dialog':
    case 'agent_needs_input':
      return 'pergunta'
    case 'quota_auto_resume_stale':
      return 'limite-voltou'
    default:
      return null
  }
}

/** Campo `error` do hook StopFailure → motivo. */
export function motivoDoErro(erro: unknown): MotivoAviso {
  switch (erro) {
    case 'rate_limit':
      return 'limite'
    case 'authentication_failed':
    case 'oauth_org_not_allowed':
    case 'cloud_credential_error':
      return 'login'
    case 'billing_error':
    case 'account_on_hold':
      return 'conta'
    case 'server_error':
      return 'servidor'
    case 'max_output_tokens':
      return 'resposta-longa'
    case 'invalid_request':
    case 'model_not_found':
      return 'recusado'
    default:
      return 'desconhecido'
  }
}

/* ───────────── quando ───────────── */

/** Aviso que a pessoa já está vendo não precisa de notificação. */
export function jaEstaNaTela(aviso: Aviso, ctx: ContextoAvisos): boolean {
  if (!ctx.janelaEmFoco) return false
  // O Kanban já mostra o card andando; com a Bigorna na frente, basta.
  if (aviso.tipo === 'card') return true
  return aviso.terminalId !== null && aviso.terminalId === ctx.terminalVisivel
}

export function silenciado(config: ConfigAvisos, ctx: ContextoAvisos): boolean {
  return config.silenciadoAte > ctx.agora || (config.silenciarNoFoco && ctx.modoFoco)
}

export function deveAvisar(aviso: Aviso, config: ConfigAvisos, ctx: ContextoAvisos): boolean {
  if (!config.tipos[aviso.tipo]) return false
  if (!config.nativo && !config.flutuante) return false
  if (silenciado(config, ctx)) return false
  return !jaEstaNaTela(aviso, ctx)
}

/* ───────────── texto ───────────── */

export interface TextoAviso {
  titulo: string
  /** Uma linha do que aconteceu. */
  linha: string
  /** Nome do projeto, ou null para a pasta pessoal. */
  projeto: string | null
}

/** Texto de quem usa vai numa linha só e curto: notificação não é lugar de parágrafo. */
export function encurtar(texto: string | null | undefined, maximo: number): string {
  const limpo = (texto ?? '').replace(/[\r\n\t]+/g, ' ').replace(/\s{2,}/g, ' ').trim()
  return limpo.length > maximo ? `${limpo.slice(0, maximo - 1).trimEnd()}…` : limpo
}

const TITULOS: Record<TipoAviso, string> = {
  esperando: 'A IA precisa de você',
  terminou: 'Tarefa pronta',
  card: 'Card andou',
  erro: 'A sessão parou com erro'
}

const LINHAS: Record<MotivoAviso, string> = {
  permissao: 'Pediu permissão para continuar',
  pergunta: 'Está esperando sua resposta',
  'limite-voltou': 'O limite de uso voltou: aperte Enter para seguir',
  pronta: 'A IA terminou de responder',
  'pronta-com-mudancas': 'A IA terminou e mudou arquivos',
  movido: 'Mudou de coluna',
  limite: 'Limite de uso atingido',
  login: 'Problema de login na conta',
  conta: 'Problema na conta ou na cobrança',
  servidor: 'Erro no servidor da API',
  'resposta-longa': 'A resposta passou do tamanho máximo',
  recusado: 'A API recusou o pedido',
  desconhecido: 'Erro desconhecido',
  'terminal-fechou': 'O terminal fechou'
}

export function textoDoAviso(aviso: Aviso): TextoAviso {
  const card = encurtar(aviso.cardTitulo, 60)
  let linha = LINHAS[aviso.motivo]
  if (aviso.motivo === 'movido') {
    const destino = aviso.coluna === 'Feito' ? 'foi forjado' : `foi para ${encurtar(aviso.coluna, 24) || 'outra coluna'}`
    linha = card ? `${card} ${destino}` : `Um card ${destino}`
  } else if (aviso.motivo === 'terminal-fechou' && aviso.codigo !== undefined) {
    linha = `${linha} com código ${aviso.codigo}`
  } else if (card) {
    linha = `${linha}: ${card}`
  }
  return { titulo: TITULOS[aviso.tipo], linha, projeto: aviso.projeto ? encurtar(aviso.projeto, 40) : null }
}

/* ───────────── juntar ───────────── */

/** Ordem de importância: o que deixa o trabalho parado vem primeiro. */
const PESO: Record<TipoAviso, number> = { esperando: 0, erro: 1, terminou: 2, card: 3 }

const PLURAL: Record<TipoAviso, (n: number) => string> = {
  esperando: (n) => `${n} esperando você`,
  erro: (n) => `${n} ${n === 1 ? 'erro' : 'erros'}`,
  terminou: (n) => `${n} ${n === 1 ? 'tarefa pronta' : 'tarefas prontas'}`,
  card: (n) => `${n} ${n === 1 ? 'card andou' : 'cards andaram'}`
}

export interface AvisoJunto {
  texto: TextoAviso
  /** O aviso mais importante: o clique leva a ele. */
  principal: Aviso
  quantidade: number
}

/** Avisos que chegam juntos viram uma notificação só. */
export function juntarAvisos(avisos: readonly Aviso[]): AvisoJunto {
  if (avisos.length === 0) throw new Error('Nada para juntar')
  const ordenados = [...avisos].sort((a, b) => PESO[a.tipo] - PESO[b.tipo])
  const principal = ordenados[0]
  if (avisos.length === 1) return { texto: textoDoAviso(principal), principal, quantidade: 1 }

  const contagem = new Map<TipoAviso, number>()
  for (const a of ordenados) contagem.set(a.tipo, (contagem.get(a.tipo) ?? 0) + 1)
  const projetos = new Set(avisos.map((a) => a.projeto))
  const projeto = projetos.size === 1 ? textoDoAviso(principal).projeto : `${projetos.size} projetos`
  if (contagem.size === 1) {
    return {
      texto: { titulo: TITULOS[principal.tipo], linha: PLURAL[principal.tipo](avisos.length), projeto },
      principal,
      quantidade: avisos.length
    }
  }
  const linha = [...contagem].map(([tipo, n]) => PLURAL[tipo](n)).join(', ')
  return { texto: { titulo: `${avisos.length} avisos da Bigorna`, linha, projeto }, principal, quantidade: avisos.length }
}

/* ───────────── configuração vinda do renderer ───────────── */

/** O renderer guarda as preferências; o main confere campo a campo antes de usar. */
export function lerConfigAvisos(valor: unknown): ConfigAvisos {
  const o = typeof valor === 'object' && valor !== null ? (valor as Record<string, unknown>) : {}
  const sim = (v: unknown, padrao: boolean): boolean => (typeof v === 'boolean' ? v : padrao)
  const tipos = typeof o.tipos === 'object' && o.tipos !== null ? (o.tipos as Record<string, unknown>) : {}
  const ate = typeof o.silenciadoAte === 'number' && Number.isFinite(o.silenciadoAte) ? Math.max(0, o.silenciadoAte) : 0
  return {
    tipos: Object.fromEntries(TIPOS_AVISO.map((t) => [t, sim(tipos[t], CONFIG_AVISOS_PADRAO.tipos[t])])) as Record<TipoAviso, boolean>,
    nativo: sim(o.nativo, CONFIG_AVISOS_PADRAO.nativo),
    flutuante: sim(o.flutuante, CONFIG_AVISOS_PADRAO.flutuante),
    som: sim(o.som, CONFIG_AVISOS_PADRAO.som),
    silenciarNoFoco: sim(o.silenciarNoFoco, CONFIG_AVISOS_PADRAO.silenciarNoFoco),
    silenciadoAte: ate
  }
}
