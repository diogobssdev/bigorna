# Bigorna

Onde o dev trabalha e se forja, de júnior a pleno.

A Bigorna é um app desktop para Windows que junta, numa tela só, as tarefas da sprint, a IA trabalhando nelas e a prova do quanto você está evoluindo:

- **Terminal com Claude Code**: o Claude Code oficial num PowerShell embutido, com o seu próprio login.
- **Prévia do servidor local** ao lado do terminal (botão Prévia): só `http://localhost`, `127.0.0.1` ou `[::1]`, numa sessão isolada que não carrega nada de fora da máquina. O desenho de segurança está em [`docs/seguranca-previa.md`](docs/seguranca-previa.md).
- **Kanban que a IA enxerga**: cada card vira contexto para o agente, e o agente devolve status para o card.
- **Agentes e automações** sem editar arquivo na mão.
- **Trilha de evolução** que transforma tarefas concluídas em evidência de crescimento.

Open source (MIT) e gratuito, sem função paga. Cada pessoa usa a própria conta do Claude; a Bigorna nunca intermedeia nem guarda credenciais.

![Sprint da Bigorna com os cards de boas-vindas](docs/sprint.png)

> Em construção. Já funciona: terminal com Claude Code, Kanban local que a IA lê e move pelo MCP, status da IA por hooks, editor do contexto da IA (CLAUDE.md, regras e agentes), trilha de evolução e modo foco. Veja o que falta em [docs/pendencias.md](docs/pendencias.md).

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
| `npm run dist` | gera o instalador do Windows em `release/` (NSIS, x64) |
| `npm run release` | gera o instalador e sobe como rascunho no GitHub Releases (precisa de `GH_TOKEN`) |

O instalador é por usuário (não pede administrador), deixa escolher a pasta e cria atalhos na área de trabalho e no menu Iniciar. Ele ainda sai **sem assinatura**: o SmartScreen avisa na primeira execução. Com `CSC_LINK` e `CSC_KEY_PASSWORD` no ambiente, o `electron-builder` assina sozinho. Desinstalar mantém o banco e as preferências.

### Atualização automática

O app instalado procura versão nova no GitHub Releases ao abrir e a cada 4 horas (dá para desligar em Configurações; a procura só manda a versão em uso). Achando uma, baixa em segundo plano, confere o sha512 do `latest.yml` e mostra um aviso: **Atualizar** reinicia já na versão nova; **Depois** deixa ela entrar quando o app fechar.

Para publicar uma versão:

1. Suba o `version` do `package.json` (por exemplo, `0.2.0`) e faça o commit.
2. Rode `npm run release` com um `GH_TOKEN` que possa escrever no repositório. Ele cria um **rascunho** de release com o instalador, o `.blockmap` e o `latest.yml`.
3. Publique o rascunho no GitHub. Só a partir daí quem usa recebe o aviso.

Sem assinatura, o updater não confere quem assinou o pacote (`verifyUpdateCodeSignature: false`). Com certificado, volte para `true`. Quem tem a 0.1.0 precisa instalar uma vez à mão a primeira versão com atualização automática.

O app instalado e o `npm run dev` usam a mesma pasta de dados (`%APPDATA%\bigorna`), então enxergam o mesmo Kanban e não abrem ao mesmo tempo.

## Como usar

É preciso ter o [Claude Code](https://code.claude.com/docs) instalado e no `PATH`. O login é feito pelo próprio Claude Code (`/login`); a Bigorna nunca vê a sua conta.

### Sprint e Claude Code

1. Em **Configurações** (`Ctrl+9`), adicione a pasta de um repositório seu como projeto.
2. Na **Sprint** (`Ctrl+2`), crie um card, ligue-o ao projeto e escreva os critérios de aceite.
3. No painel do card, aperte **Começar no terminal**. A Bigorna abre uma aba de terminal na pasta do projeto e inicia o Claude Code já sabendo qual é o card.
4. O Claude Code lê o card, move para *Em progresso*, cria subtarefas, registra progresso e entrega em *Em revisão*. Comandos rodados e arquivos editados aparecem na linha do tempo do card.
5. Você revisa e move para *Feito*. Só você forja um card: a IA não consegue mover para *Feito*.

Por trás disso há um servidor MCP local (só em `127.0.0.1`, com token novo a cada início) e hooks HTTP do Claude Code, que mostram se a IA está trabalhando, esperando você ou terminou. A Bigorna não altera a configuração do seu Claude Code: tudo vai por `--mcp-config` e `--settings` só nas sessões que ela abre. O modo de permissão padrão é o automático do Claude Code, em que um classificador barra o que parece perigoso; cada projeto pode escolher outro em Configurações.

### Contexto da IA

A tela **Contexto da IA** (`Ctrl+5`) edita o que o Claude Code lê em cada projeto: `CLAUDE.md`, `CLAUDE.local.md`, regras em `.claude/rules` (com `paths` para valer só em parte do código) e subagentes em `.claude/agents`. O editor dá nota ao `CLAUDE.md`, aponta frases vagas e comandos que não existem no `package.json`, oferece blocos prontos com a stack detectada e mostra o diff antes de gravar.

### Evolução e foco

- **Evolução** (`Ctrl+6`): cada card forjado vira evidência, com XP pelo tamanho (P 10, M 25, G 60), XP por stack e hábitos de dev com IA (critérios, plano, sessão com IA, progresso). A **matriz júnior → pleno** mostra quatro eixos (técnica, autonomia, qualidade, colaboração), cada critério com a meta e os cards que contam a favor, e exporta tudo em Markdown para levar a uma conversa de feedback. Tudo calculado só com os dados da sua máquina.
- **Modo foco** (`Ctrl+Shift+F`): esconde a navegação e deixa o terminal com um pomodoro de 25 + 5 minutos.
- **Diário de bordo** (`Ctrl+4`): os cards mexidos e os seus commits do dia, e um rascunho da daily para copiar. Nada sai da máquina sem você colar.
- **Perfis de conta** (Configurações): uma conta do Claude Code por perfil, cada uma com a própria pasta (`CLAUDE_CONFIG_DIR`). Você escolhe o perfil no card, e a troca abre uma sessão nova que continua pela passagem de contexto. A Bigorna nunca vê o login.
- **Automações** (`Ctrl+7`): "quando um card for para Em revisão, rodar o revisor mentor". Cada regra pede sua confirmação (por padrão), tem limite por dia e deixa registro. O agente roda num Claude Code comum, no modo de permissão do projeto.
- **Card por pedido**: o que você pede ao Claude Code no terminal vira card sozinho, em "Em progresso" e no projeto da aba, e a IA o mantém em dia até "Em revisão".
- **ai-squad**: skill nativa em toda sessão. O processo cresce com o risco da tarefa, e quem implementa nunca aprova o próprio trabalho.
- **Evals da IA** (em Segurança): um Claude Haiku separado confere cada resposta e, quando reprova, a lição validada entra no CLAUDE.md do projeto. Veja [docs/evals.md](docs/evals.md).
- **Segurança** (`Ctrl+8`): o que está ligado, o modo de cada projeto, as ferramentas de cada subagente e o registro do que a IA fez em todos os cards.

### Sprint por projeto, uso da IA e ranking

- **Sprint por projeto**: uma aba por projeto em cima do quadro, além de Todos e Sem projeto. Cada projeto pode ter o próprio ciclo; sem um, vale o sprint geral.
- **Uso da IA** na barra lateral: quanto já foi do limite de 5 horas e do semanal da conta do Claude, na última leitura do Claude Code.
- **Ranking global** (Evolução → Ranking), opcional: entre com o GitHub e escolha se quer aparecer. Só saem da máquina o nome escolhido, o XP e o número de cards forjados. Como ligar o servidor: [docs/ranking.md](docs/ranking.md).

### Atalhos

| Atalho | O que faz |
| --- | --- |
| `Ctrl+1` a `Ctrl+9` | Home, Sprint, Terminal, Diário, Contexto da IA, Evolução, Automações, Segurança, Configurações |
| `Ctrl+K` | paleta: buscar card, começar card, criar card, navegar |
| `Ctrl+Tab` | próxima aba de terminal |
| `Ctrl+Alt+←` / `Ctrl+Alt+→` | troca de projeto no Terminal e na Sprint |
| `Alt+←` / `Alt+→` | move o card focado de coluna |
| `Ctrl+Shift+F` | modo foco |
| `Ctrl+C` / `Ctrl+V` no terminal | copia a seleção (sem seleção, interrompe) / cola |

O terminal abre o PowerShell 7 (`pwsh`) se ele estiver instalado, senão o Windows PowerShell. Trocar de tela não encerra a sessão.

### Dados

Cards, projetos e eventos ficam num SQLite local em `%APPDATA%\bigorna\bigorna.db` (`node:sqlite`, embutido no Electron). As configurações que a Bigorna passa ao Claude Code ficam em `%APPDATA%\bigorna\claude\` e não contêm segredo: o token vai por variável de ambiente só para o processo do terminal.

### Dicas para desenvolver

- `BIGORNA_DEBUG_MCP=1 npm run dev` imprime o endereço e o token do servidor local no console (só fora do app empacotado), para testar com `curl` ou `claude -p`.
- `npx electron-vite dev --remoteDebuggingPort 9333` abre a porta de depuração do Chromium para automatizar a interface.

## Stack

Electron, electron-vite, React 19 e TypeScript. Terminal com xterm.js e node-pty (ConPTY no Windows). MCP com `@modelcontextprotocol/sdk`. SQLite com `node:sqlite`. Fontes Inter e JetBrains Mono empacotadas no app.

## Roadmap

0. Fundação: casca do app, design system e base segura do Electron
1. MVP: terminal do Claude Code + Kanban conversando por MCP local *(pronto)*
2. Workspace: abas, worktrees, Home com foco do dia, paleta de comandos *(abas, Home, paleta e modo foco prontos; falta worktree)*
3. Agentes, automações e editor visual do CLAUDE.md *(pronta)*
4. Estúdio visual com prévia e notas para a IA *(prévia isolada pronta; faltam as notas)*
5. Integrações: Azure DevOps e Jira
6. Trilha de evolução júnior → pleno *(matriz com quatro eixos e exportação prontas)*
7. Instalador, atualização automática e release público

## Segurança

Seguro por padrão: renderer isolado e em sandbox, CSP restrita, servidores locais só em `127.0.0.1` e nenhuma telemetria sem permissão. Para reportar uma falha, veja [SECURITY.md](SECURITY.md).

## Contribuindo

Leia o [CLAUDE.md](CLAUDE.md): ele resume stack, convenções e regras do projeto, para pessoas e para a IA.

## Licença

[MIT](LICENSE)
