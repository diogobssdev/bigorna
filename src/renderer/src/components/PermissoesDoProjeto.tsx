import type { Projeto } from '../../../shared/api'
import type { Agente } from '../contexto'
import { MODOS, ferramentaDeRisco } from '../permissoes'
import { Icon } from './Icon'

export interface AgenteLido {
  caminho: string
  agente: Agente | null
}

interface PermissoesDoProjetoProps {
  projeto: Projeto
  /** null enquanto lê o .claude/agents do projeto. */
  agentes: AgenteLido[] | null
}

/** Modo do projeto e, para cada subagente, as ferramentas que ele recebe. */
export function PermissoesDoProjeto({ projeto, agentes }: PermissoesDoProjetoProps): React.JSX.Element {
  const solto = projeto.modoPermissao === 'acceptEdits' || projeto.modoPermissao === 'auto'
  return (
    <li className="permissoes-projeto" data-atencao={solto || undefined}>
      <div className="seguranca-projeto-cabecalho">
        <Icon nome="pasta" tamanho={14} />
        <strong>{projeto.nome}</strong>
        <span className="chip" data-atencao={solto || undefined} title={MODOS[projeto.modoPermissao].dica}>
          {MODOS[projeto.modoPermissao].rotulo}
        </span>
        {projeto.worktree && <span className="chip">worktree por card</span>}
      </div>
      {agentes && agentes.length === 0 && <p className="dica">Nenhum subagente em .claude/agents.</p>}
      {agentes && agentes.length > 0 && (
        <ul className="seguranca-agentes">
          {agentes.map(({ caminho, agente }) => (
            <li key={caminho}>
              <span className="seguranca-agente-nome">
                <Icon nome="robo" tamanho={14} />
                {agente?.nome || caminho}
              </span>
              <span className="seguranca-ferramentas">
                {!agente ? (
                  <span className="dica">Não consegui ler o cabeçalho do arquivo.</span>
                ) : agente.ferramentas.length === 0 ? (
                  <span className="chip" data-atencao>
                    todas as ferramentas da sessão
                  </span>
                ) : (
                  agente.ferramentas.map((f) => (
                    <span key={f} className="chip" data-atencao={ferramentaDeRisco(f) || undefined}>
                      {f}
                    </span>
                  ))
                )}
              </span>
            </li>
          ))}
        </ul>
      )}
    </li>
  )
}
