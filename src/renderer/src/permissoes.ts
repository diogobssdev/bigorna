import type { ModoPermissao } from '../../shared/api'

/** Como cada modo de permissão aparece para quem usa. */
export const MODOS: Record<ModoPermissao, { rotulo: string; dica: string }> = {
  auto: {
    rotulo: 'Automático',
    dica: 'Trabalha sem perguntar a cada passo. Um classificador do Claude Code barra o que parece perigoso. Revise o diff antes de commitar.'
  },
  default: { rotulo: 'Pedir sempre', dica: 'Pede antes de editar arquivos e de rodar comandos. O mais seguro.' },
  plan: { rotulo: 'Planejar antes', dica: 'Só lê e propõe um plano; nada muda até você aprovar.' },
  acceptEdits: {
    rotulo: 'Aceitar edições',
    dica: 'Edita arquivos sem perguntar. Comandos ainda pedem. Revise o diff antes de commitar.'
  }
}

/** Ferramentas que mudam a máquina ou saem dela: merecem um olhar a mais num agente. */
const QUE_MUDAM = new Set(['Edit', 'Write', 'MultiEdit', 'NotebookEdit', 'Bash', 'WebFetch', 'WebSearch'])

export function ferramentaDeRisco(ferramenta: string): boolean {
  return QUE_MUDAM.has(ferramenta) || ferramenta.startsWith('mcp__')
}
