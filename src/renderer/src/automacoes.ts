import type { AcaoAutomacao, Automacao, Gatilho, IconeBot, NovaAutomacao, QuemMoveu } from '../../shared/api'

/** Textos e cálculos dos bots, sem IPC: a tela e a prévia usam os mesmos. */

export const QUEM: Record<QuemMoveu, string> = { qualquer: 'qualquer um', voce: 'você', ia: 'a IA' }

export const GATILHO: Record<Gatilho, { titulo: string; descricao: string; icone: IconeBot }> = {
  horario: { titulo: 'Num horário', descricao: 'Todo dia, com o app aberto', icone: 'relogio' },
  'abrir-projeto': { titulo: 'Ao abrir um projeto', descricao: 'Primeiro terminal do dia na pasta', icone: 'terminal' },
  movido: { titulo: 'Ao mover um card', descricao: 'Quando o card chega numa coluna', icone: 'sprint' }
}

export const ACAO: Record<AcaoAutomacao, { titulo: string; descricao: string; icone: IconeBot }> = {
  tarefas: { titulo: 'Mandar as tarefas do dia', descricao: 'Notificação do Windows e recado no app', icone: 'mensagem' },
  agente: { titulo: 'Chamar um agente', descricao: 'Abre o Claude Code com um subagente do projeto', icone: 'robo' },
  comando: { titulo: 'Rodar um comando', descricao: 'Num terminal visível, sempre com o seu sim', icone: 'terminal' },
  comentar: { titulo: 'Comentar no card', descricao: 'Escreve um recado fixo no card', icone: 'check' }
}

/** Ação que não faz sentido com o gatilho: comentar precisa de um card. */
export function acaoPermitida(gatilho: Gatilho, acao: AcaoAutomacao): boolean {
  return acao !== 'comentar' || gatilho === 'movido'
}

export interface Modelo {
  id: string
  bot: NovaAutomacao
  /** Uma linha sobre por que vale a pena. */
  porque: string
}

const BASE: NovaAutomacao = {
  nome: '',
  icone: 'raio',
  gatilho: 'movido',
  coluna: 'Em revisão',
  hora: null,
  diasUteis: false,
  projetoId: null,
  quem: 'qualquer',
  acao: 'agente',
  alvo: '',
  confirmar: true,
  limiteDia: 5
}

export const MODELOS: Modelo[] = [
  {
    id: 'aviso-diario',
    porque: 'Começa o dia sabendo o que está em andamento, em revisão e a fazer.',
    bot: {
      ...BASE,
      nome: 'Aviso diário das tarefas do Sprint',
      icone: 'sprint',
      gatilho: 'horario',
      coluna: null,
      hora: '09:00',
      diasUteis: true,
      acao: 'tarefas',
      confirmar: false,
      limiteDia: 1
    }
  },
  {
    id: 'revisao-mentor',
    porque: 'Um segundo olhar em todo card que chega em revisão, antes de você abrir o PR.',
    bot: { ...BASE, nome: 'Revisão com o mentor', icone: 'robo', acao: 'agente', alvo: 'revisor-mentor' }
  },
  {
    id: 'dependencias',
    porque: 'Dependências em dia no primeiro terminal do projeto, sem lembrar de rodar.',
    bot: {
      ...BASE,
      nome: 'Dependências em dia',
      icone: 'terminal',
      gatilho: 'abrir-projeto',
      coluna: null,
      acao: 'comando',
      alvo: 'npm install',
      limiteDia: 1
    }
  },
  {
    id: 'recado-ao-abrir',
    porque: 'Ao abrir o projeto, o que tem dele no quadro.',
    bot: {
      ...BASE,
      nome: 'Tarefas ao abrir o projeto',
      icone: 'mensagem',
      gatilho: 'abrir-projeto',
      coluna: null,
      acao: 'tarefas',
      confirmar: false,
      limiteDia: 3
    }
  }
]

export const BOT_VAZIO: NovaAutomacao = { ...BASE, icone: 'raio', alvo: '' }

export function paraNova(a: Automacao): NovaAutomacao {
  return {
    nome: a.nome,
    icone: a.icone,
    gatilho: a.gatilho,
    coluna: a.coluna,
    hora: a.hora,
    diasUteis: a.diasUteis,
    projetoId: a.projetoId,
    quem: a.quem,
    acao: a.acao,
    alvo: a.alvo,
    confirmar: a.confirmar,
    limiteDia: a.limiteDia
  }
}

const DIAS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb']

/** Próximo momento em que um bot de horário roda, contando com o app aberto. */
export function proximaVez(hora: string, diasUteis: boolean, jaRodouHoje: boolean, agora = new Date()): Date {
  const [h, m] = hora.split(':').map(Number)
  const d = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate(), h, m)
  if (jaRodouHoje || d <= agora) d.setDate(d.getDate() + 1)
  while (diasUteis && (d.getDay() === 0 || d.getDay() === 6)) d.setDate(d.getDate() + 1)
  return d
}

export function rotuloDaVez(d: Date, agora = new Date()): string {
  const hoje = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate())
  const dia = Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() - hoje.getTime()) / 86_400_000)
  const hora = d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
  if (dia === 0) return `hoje às ${hora}`
  if (dia === 1) return `amanhã às ${hora}`
  return `${DIAS[d.getDay()]} às ${hora}`
}

/** "Quando ..., ..." numa frase, como o bot vai agir. */
export function fraseDoBot(a: NovaAutomacao, nomeProjeto: (id: string | null) => string): { quando: string; entao: string } {
  const onde = a.projetoId ? ` de ${nomeProjeto(a.projetoId)}` : ''
  let quando: string
  if (a.gatilho === 'horario') {
    quando = `Todo ${a.diasUteis ? 'dia útil' : 'dia'} às ${a.hora ?? '--:--'}`
  } else if (a.gatilho === 'abrir-projeto') {
    quando = a.projetoId ? `Ao abrir ${nomeProjeto(a.projetoId)} pela primeira vez no dia` : 'Ao abrir qualquer projeto pela primeira vez no dia'
  } else {
    const por = a.quem === 'qualquer' ? '' : `, movido por ${QUEM[a.quem]}`
    quando = `Quando um card${onde} chegar em ${a.coluna ?? '(coluna)'}${por}`
  }
  let entao: string
  if (a.acao === 'tarefas') {
    const escopo = a.projetoId ? `de ${nomeProjeto(a.projetoId)}` : a.gatilho === 'abrir-projeto' ? 'do projeto aberto' : 'do Sprint'
    entao = `mando as tarefas ${escopo} numa notificação e num recado aqui no app`
  } else if (a.acao === 'agente') {
    const onde = a.gatilho === 'movido' ? 'numa aba do card' : 'numa aba do projeto'
    entao = `abro o Claude Code ${onde} e chamo o agente ${a.alvo || '(escolha um)'}`
  } else if (a.acao === 'comando') {
    entao = `abro um terminal na pasta do projeto e rodo ${a.alvo ? `"${a.alvo}"` : '(o comando)'}`
  } else {
    entao = 'escrevo um comentário no card'
  }
  return { quando, entao }
}
