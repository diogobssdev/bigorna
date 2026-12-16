import type { EventoComCard, TipoEvento } from '../../shared/api'
import type { NomeIcone } from './components/Icon'

/**
 * O que merece um olhar na tela Segurança (puro, sem IPC). A Bigorna não
 * bloqueia nada aqui: o Claude Code já pediu permissão antes de rodar. Isto só
 * destaca, depois, o que vale conferir.
 */

interface Regra {
  padrao: RegExp
  motivo: string
}

/** Comandos que apagam, publicam, sobem código ou rodam coisa baixada da internet. */
const COMANDOS_DE_RISCO: Regra[] = [
  { padrao: /\brm\s+(-\w*[rf]\w*\s+)+/i, motivo: 'apaga arquivos em massa' },
  { padrao: /\bRemove-Item\b.*-Recurse/i, motivo: 'apaga pastas inteiras' },
  { padrao: /\b(rd|rmdir)\s+\/s\b|\bdel\s+\/[sq]\b/i, motivo: 'apaga pastas inteiras' },
  { padrao: /\bgit\s+push\b.*(--force\b|-f\b|--force-with-lease)/i, motivo: 'reescreve o histórico remoto' },
  { padrao: /\bgit\s+push\b/i, motivo: 'envia código para fora da máquina' },
  { padrao: /\bgit\s+reset\s+--hard\b/i, motivo: 'descarta mudanças locais' },
  { padrao: /\bgit\s+clean\s+-\w*f/i, motivo: 'apaga arquivos não versionados' },
  { padrao: /\bgit\s+branch\s+-D\b/i, motivo: 'apaga branch sem conferir merge' },
  { padrao: /\bgit\s+(checkout|restore)\s+(--\s+)?\.(\s|$)/i, motivo: 'descarta mudanças locais' },
  { padrao: /\b(curl|wget|iwr|Invoke-WebRequest|irm|Invoke-RestMethod)\b.*\|\s*(sh|bash|zsh|iex|Invoke-Expression|python|node)\b/i, motivo: 'roda script baixado da internet' },
  { padrao: /\b(iex|Invoke-Expression)\b/i, motivo: 'executa texto como código' },
  { padrao: /\b(npm|pnpm|yarn)\s+publish\b/i, motivo: 'publica um pacote' },
  { padrao: /\bsudo\b|\bStart-Process\b.*-Verb\s+RunAs/i, motivo: 'pede privilégio de administrador' },
  { padrao: /\bchmod\s+(-R\s+)?777\b/i, motivo: 'libera acesso total ao arquivo' },
  { padrao: /\b(DROP\s+(TABLE|DATABASE)|TRUNCATE\s+TABLE)\b/i, motivo: 'apaga dados do banco' },
  { padrao: /\b(mkfs|format\s+[a-z]:|dd\s+if=)/i, motivo: 'mexe no disco' },
  { padrao: /\bSet-ExecutionPolicy\b|\breg\s+(add|delete)\b/i, motivo: 'muda configuração do Windows' }
]

/** Arquivos que costumam guardar segredo. */
const ARQUIVOS_SENSIVEIS: Regra[] = [
  { padrao: /(^|[\\/])\.env(\.|$)/i, motivo: 'arquivo de variáveis (.env)' },
  { padrao: /(^|[\\/])\.ssh[\\/]|id_(rsa|ed25519)/i, motivo: 'chave SSH' },
  { padrao: /credentials|secrets?\.(json|ya?ml)|\.pem$|\.pfx$|\.p12$/i, motivo: 'credencial ou certificado' },
  { padrao: /(^|[\\/])\.(npmrc|pypirc|netrc)$/i, motivo: 'token de registro de pacotes' },
  { padrao: /(^|[\\/])\.claude[\\/]settings(\.local)?\.json$/i, motivo: 'permissões do Claude Code' },
  { padrao: /(^|[\\/])\.github[\\/]workflows[\\/]/i, motivo: 'pipeline de CI' }
]

/** Por que este evento pede atenção, ou null. */
export function riscoDoEvento(evento: Pick<EventoComCard, 'tipo' | 'texto'>): string | null {
  const regras = evento.tipo === 'comando' ? COMANDOS_DE_RISCO : evento.tipo === 'arquivo' ? ARQUIVOS_SENSIVEIS : null
  return regras?.find((r) => r.padrao.test(evento.texto))?.motivo ?? null
}

export type GrupoTipo = 'comando' | 'arquivo' | 'kanban' | 'sessao' | 'conversa'

export const GRUPO_DO_TIPO: Record<TipoEvento, GrupoTipo> = {
  comando: 'comando',
  arquivo: 'arquivo',
  sessao: 'sessao',
  criado: 'kanban',
  editado: 'kanban',
  movido: 'kanban',
  subtarefa: 'kanban',
  comentario: 'conversa',
  progresso: 'conversa'
}

export const ICONE_DO_TIPO: Record<TipoEvento, NomeIcone> = {
  comando: 'terminal',
  arquivo: 'arquivo',
  sessao: 'play',
  criado: 'mais',
  editado: 'contexto',
  movido: 'seta',
  subtarefa: 'check',
  comentario: 'mensagem',
  progresso: 'evolucao'
}

export const ROTULO_TIPO: Record<TipoEvento, string> = {
  criado: 'criou card',
  editado: 'editou card',
  movido: 'moveu card',
  comentario: 'comentou',
  progresso: 'progresso',
  subtarefa: 'subtarefa',
  comando: 'comando',
  arquivo: 'arquivo',
  sessao: 'sessão'
}

/** AAAA-MM-DD local do instante ISO. */
export function diaDe(iso: string): string {
  const d = new Date(iso)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** "Hoje", "Ontem" ou "seg, 14 dez". */
export function rotuloDoDia(dia: string, hoje: string): string {
  if (dia === hoje) return 'Hoje'
  const [a, m, d] = dia.split('-').map(Number)
  const data = new Date(a, m - 1, d)
  const ontem = new Date()
  ontem.setDate(ontem.getDate() - 1)
  if (dia === diaDe(ontem.toISOString())) return 'Ontem'
  const semana = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'][data.getDay()]
  const mes = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'][m - 1]
  return `${semana}, ${d} ${mes}`
}

export function horaDe(iso: string): string {
  return new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
}
