# Bigorna

Onde o dev trabalha e se forja, de júnior a pleno.

A Bigorna é um app desktop para Windows que junta, numa tela só, as tarefas da sprint, a IA trabalhando nelas e a prova do quanto você está evoluindo:

- **Terminal com Claude Code**: o Claude Code oficial num PowerShell embutido, com o seu próprio login.
- **Kanban que a IA enxerga**: cada card vira contexto para o agente, e o agente devolve status para o card.
- **Agentes e automações** sem editar arquivo na mão.
- **Trilha de evolução** que transforma tarefas concluídas em evidência de crescimento.

Open source (MIT) e gratuito, sem função paga. Cada pessoa usa a própria conta do Claude; a Bigorna nunca intermedeia nem guarda credenciais.

![Tela inicial da Bigorna](docs/tela-inicial.png)

> Em construção: fase 0 (fundação). O app abre com o tema e as telas base; terminal e Kanban chegam na fase 1.

## Rodando localmente

Requisitos: Node.js 22 ou mais novo e Git. Desenvolvido para Windows 10 e 11.

```bash
git clone https://github.com/diogobssdev/bigorna.git
cd bigorna
npm install
npm run dev
```

| Comando | O que faz |
| --- | --- |
| `npm run dev` | abre o app com recarga automática |
| `npm run typecheck` | checa os tipos |
| `npm run build` | gera o build de produção em `out/` |
| `npm run preview` | abre o build de produção |

## Stack

Electron, electron-vite, React 19 e TypeScript. Fontes Inter e JetBrains Mono empacotadas no app.

## Roadmap

0. Fundação: casca do app, design system e base segura do Electron *(agora)*
1. MVP: terminal do Claude Code + Kanban conversando por MCP local
2. Workspace: abas, worktrees, Home com foco do dia, paleta de comandos
3. Agentes, automações e editor visual do CLAUDE.md
4. Estúdio visual com prévia e notas para a IA
5. Integrações: Azure DevOps e Jira
6. Trilha de evolução júnior → pleno
7. Instalador, atualização automática e release público

## Segurança

Seguro por padrão: renderer isolado e em sandbox, CSP restrita, servidores locais só em `127.0.0.1` e nenhuma telemetria sem permissão. Para reportar uma falha, veja [SECURITY.md](SECURITY.md).

## Contribuindo

Leia o [CLAUDE.md](CLAUDE.md): ele resume stack, convenções e regras do projeto, para pessoas e para a IA.

## Licença

[MIT](LICENSE)
