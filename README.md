# Bigorna

Onde o dev trabalha e se forja, de júnior a pleno.

A Bigorna é um app desktop para Windows que junta, numa tela só, as tarefas da sprint, a IA trabalhando nelas e a prova do quanto você está evoluindo:

- **Terminal com Claude Code**: o Claude Code oficial num PowerShell embutido, com o seu próprio login.
- **Kanban que a IA enxerga**: cada card vira contexto para o agente, e o agente devolve status para o card.
- **Agentes e automações** sem editar arquivo na mão.
- **Trilha de evolução** que transforma tarefas concluídas em evidência de crescimento.

Open source (MIT) e gratuito, sem função paga. Cada pessoa usa a própria conta do Claude; a Bigorna nunca intermedeia nem guarda credenciais.

![Tela inicial da Bigorna](docs/tela-inicial.png)

> Em construção: fase 1 (MVP). O terminal já abre um PowerShell de verdade com o Claude Code; o Kanban vem a seguir.

## Rodando localmente

Requisitos: Node.js 22 ou mais novo e Git. Desenvolvido para Windows 10 e 11.

```bash
git clone https://github.com/diogobssdev/bigorna.git
cd bigorna
npm install
npm run dev
```

O `npm install` também baixa o binário do Electron (script `postinstall`). Desde o Electron 45 o pacote não faz mais isso sozinho, e sem o binário o `npm run dev` falha. Se ainda assim aparecer erro dizendo que o Electron não foi instalado, rode:

```bash
npx install-electron
```

| Comando | O que faz |
| --- | --- |
| `npm run dev` | abre o app com recarga automática |
| `npm run typecheck` | checa os tipos |
| `npm run build` | gera o build de produção em `out/` |
| `npm run preview` | abre o build de produção |

### Terminal

A tela Terminal (`Ctrl+3`) abre o PowerShell 7 (`pwsh`) se ele estiver instalado, senão o Windows PowerShell, na sua pasta de usuário. O botão **Abrir Claude Code** digita `claude` no shell: é preciso ter o [Claude Code](https://code.claude.com/docs) instalado e no `PATH`. O login é feito pelo próprio Claude Code (`/login`).

- `Ctrl+C` copia quando há texto selecionado; sem seleção, interrompe o comando.
- `Ctrl+V` cola.
- Trocar de tela não encerra a sessão.

## Stack

Electron, electron-vite, React 19 e TypeScript. Terminal com xterm.js e node-pty (ConPTY no Windows). Fontes Inter e JetBrains Mono empacotadas no app.

## Roadmap

0. Fundação: casca do app, design system e base segura do Electron
1. MVP: terminal do Claude Code + Kanban conversando por MCP local *(agora: terminal pronto)*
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
