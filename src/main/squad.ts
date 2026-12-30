import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import skill from './squad/SKILL.md?raw'
import dev from './squad/agentes/dev.md?raw'
import mutacao from './squad/agentes/mutacao.md?raw'
import qa from './squad/agentes/qa.md?raw'
import revisor from './squad/agentes/revisor.md?raw'
import instrucoes from './squad/instrucoes.md?raw'

/**
 * A skill nativa da Bigorna (ai-squad) vai como plugin do Claude Code, por
 * --plugin-dir, só nas sessões que o app abre. Nada é instalado no ~/.claude
 * de quem usa, e ela vale para qualquer perfil de conta.
 */
export interface ArquivosSquad {
  /** Para `claude --plugin-dir`. */
  pastaPlugin: string
  /** Para `claude --append-system-prompt-file`: manda usar a skill em toda tarefa. */
  arquivoInstrucoes: string
}

export function gravarSquad(pasta: string, versao: string): ArquivosSquad {
  const pastaPlugin = join(pasta, 'plugin')
  const arquivoInstrucoes = join(pasta, 'bigorna-instrucoes.md')
  const manifesto = { name: 'bigorna', version: versao, description: 'Skill nativa da Bigorna: ai-squad' }
  const arquivos: [string, string][] = [
    [join(pastaPlugin, '.claude-plugin', 'plugin.json'), `${JSON.stringify(manifesto, null, 2)}\n`],
    [join(pastaPlugin, 'skills', 'ai-squad', 'SKILL.md'), skill],
    [join(pastaPlugin, 'agents', 'dev.md'), dev],
    [join(pastaPlugin, 'agents', 'qa.md'), qa],
    [join(pastaPlugin, 'agents', 'revisor.md'), revisor],
    [join(pastaPlugin, 'agents', 'mutacao.md'), mutacao],
    [arquivoInstrucoes, instrucoes]
  ]
  for (const [arquivo, conteudo] of arquivos) {
    mkdirSync(dirname(arquivo), { recursive: true })
    writeFileSync(arquivo, conteudo, 'utf8')
  }
  return { pastaPlugin, arquivoInstrucoes }
}
