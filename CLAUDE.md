# Bigorna

App desktop para Windows que vira a base do dia de trabalho do dev: terminal com Claude Code, Kanban da sprint que a IA enxerga, agentes e uma trilha de evolução de júnior para pleno. Open source (MIT) e gratuito. Toda a interface e a documentação são em português do Brasil.

Fase atual: **1 (MVP) pronta**, com partes das fases 2, 3 e 6 adiantadas: Kanban local, MCP e hooks do Claude Code, abas por card, paleta, Contexto da IA (CLAUDE.md, regras e agentes), Evolução, modo foco, passagem de contexto por card, worktree e modo de permissão por projeto, painel de uso, preferências, diário de bordo, tela Segurança, MCPs, tema claro, perfis de conta, automações, checkpoints, revisão da tarefa, biblioteca de prompts, print colado no terminal, skins da bigorna por rank, temas e notificações. O que falta está em `docs/pendencias.md`.

## Stack

- Electron + electron-vite + Vite
- React 19 + TypeScript (strict)
- CSS puro com design tokens em `src/renderer/src/styles/tokens.css`
- Fontes locais via `@fontsource`: Inter (interface), Space Grotesk (títulos) e JetBrains Mono (código e terminal)
- Terminal: `@xterm/xterm` + `@xterm/addon-fit` no renderer, `node-pty` no main (N-API, já vem compilado para Windows; não precisa de electron-rebuild)
- MCP: `@modelcontextprotocol/sdk` (HTTP sem estado) + `zod` para os esquemas das ferramentas
- Banco: `node:sqlite` (`DatabaseSync`, embutido no Node do Electron; sem módulo nativo), migrações por `PRAGMA user_version` em `src/main/banco.ts`
- Oficina 3D: `three`, só no renderer, empacotado num chunk próprio carregado por `import()` (nunca de CDN)
- Arrastar e soltar nativo do HTML (sem dnd-kit); estado com hooks do React (sem Zustand)

## Comandos

```bash
npm install          # instalar dependências (Node 22 ou mais novo); o postinstall baixa o Electron
npm run dev          # abrir o app com recarga automática
npm run typecheck    # checar tipos do main/preload e do renderer
npm test             # testes (node --test) do git dos checkpoints, revisão, diff e prompts
npm run build        # typecheck + build de produção em out/
npm run preview      # abrir o build de produção
npm run dist         # instalador do Windows em release/ (electron-builder, NSIS)
```

Rode `npm run build` antes de commitar. Ele precisa passar sem erro.

## Estrutura

```
src/
  main/        processo principal (Node): janela, IPC, segurança, terminal (node-pty)
    banco.ts       SQLite e migrações
    kanban.ts      cards, subtarefas, eventos e projetos (toda validação de domínio)
    mcp.ts         servidor local: /mcp (ferramentas do Kanban), /hooks e /uso (status e uso da IA)
    ia.ts          estado das sessões do Claude Code a partir dos hooks e da status line
    historico.ts   conversas do Claude Code abertas pelo app (session_id, pasta, perfil) para retomar com --resume
    previa.ts      prévia do servidor local (WebContentsView isolada; desenho em docs/seguranca-previa.md)
    worktree.ts    git worktree por card (cria e remove, nunca com --force)
    perfis.ts      perfis de conta (nome + pasta para CLAUDE_CONFIG_DIR; nunca lê o que há nela)
    git.ts         git por execFile, sem shell
    diario.ts      eventos e seus commits de um dia, para o diário
    contexto.ts    leitura e escrita de CLAUDE.md, regras, agentes e MCPs (.mcp.json) dos projetos
    evolucao.ts    XP e evidências a partir dos cards forjados
    checkpoints.ts checkpoints por projeto (banco) e voltar; o git deles em checkpointsGit.ts
    revisao.ts     revisão da tarefa por aba: base no início, aviso no fim, aprovar e desfazer
    cardDaAba.ts   todo pedido no Claude Code tem card: abre, liga a aba a ele e avisa a IA
    evals.ts       nota de cada resposta da IA (turno montado pelos hooks, fila, lições no CLAUDE.md); juizEvals.ts roda o juiz
    squad.ts       grava a skill nativa ai-squad (textos em squad/) como plugin das sessões
    prompts.ts     biblioteca de prompts (globais e por projeto), importar e exportar
    metricas.ts    métricas do Sprint (sprints, burndown, tempo por coluna) recalculadas dos eventos criado e movido
    notificacoes.ts avisos (toast, rajada, contador na barra); avisoFlutuante.ts o pop-up; naoPerturbe.ts o estado do Windows
    automacoes.ts  bots: gatilhos (horário, abrir projeto, mover card), disparos com confirmação e limite por dia
    conta.ts       conta opcional e ranking (regras); nuvem.ts fala com o Supabase por fetch; contaIpc.ts liga ao Electron; contaServidor.ts tem URL e chave pública
    ipc.ts         handlers IPC do Kanban, projetos, IA, contexto e evolução
  preload/     ponte com contextBridge; só expõe funções de src/shared/api.ts
  shared/      tipos e nomes de canais IPC usados pelos dois lados
  renderer/    interface React (sem acesso ao Node)
    src/components/  componentes (Sidebar, TopBar, PainelTerminal, PainelCard, Paleta, ModoFoco...)
    src/screens/     telas (Home, Sprint, Workspace, Diario, Contexto, Evolucao, Automacoes, Seguranca, Configuracoes)
    src/dados.ts     hooks que leem o main e assinam as mudanças
    src/preferencias.ts  preferências de aparência e ritmo (localStorage, sem IPC)
    src/diario.ts    resumo do dia e rascunho da daily (puro)
    src/mcps.ts      servidores do .mcp.json, liga e desliga, edição cirúrgica do JSON (puro)
    src/contexto.ts  avaliação do CLAUDE.md, diff e formato dos agentes (puro, sem IPC)
    src/oficina/     oficina 3D atrás das telas: motor.ts (laço e API), cenario, bras, objetos, enfeites (por tema)
    src/temas/       um JSON por tema visual (guia em docs/temas.md); regras em shared/temas.ts
    src/styles/      tokens.css, global.css e componentes.css
```

## Segurança (inegociável)

A Bigorna roda agentes que executam comandos na máquina de quem usa. Tudo começa no modo mais seguro.

- `contextIsolation: true`, `sandbox: true`, `nodeIntegration: false`, `webviewTag: false` em toda janela.
- O renderer nunca importa `electron` nem módulos do Node. Tudo passa pelo preload.
- Canal IPC novo exige três passos: tipo e nome em `src/shared/api.ts`, handler no main que valida o remetente com `assertTrustedSender` e os argumentos, e exposição de uma função específica no preload.
- Nunca expor `ipcRenderer` inteiro, `require` ou `process` para o renderer. Ouvintes do preload nunca repassam o objeto do evento.
- O main escolhe o que o terminal executa (shell, pasta, ambiente). O renderer só manda teclas e tamanho, e só para sessões que ele mesmo abriu.
- A CSP em `src/renderer/index.html` é restrita. Afrouxar exige justificar no PR.
- Links externos abrem no navegador do sistema; o renderer não navega para fora do app.
- Servidores locais (MCP, receptor de hooks) ouvem só em `127.0.0.1` e exigem token gerado a cada início.
- Segredos (tokens de Azure DevOps, Jira, MCPs) só via `safeStorage`. Nunca em texto puro, log ou SQLite sem criptografia.
- A Bigorna nunca lê, guarda ou repassa credenciais do Claude. O login é do próprio Claude Code (`/login`).
- Nenhuma telemetria sem opt-in explícito. O ranking só publica nome, XP e número de cards, e só com `visivel` ligado pela pessoa.
- O servidor do ranking é `supabase/ranking.sql`: tabela fechada, tudo por função `security definer`. No repositório só entra a chave publishable.

## Design

O visual é prioridade: o app precisa ser bonito e confortável para um dia inteiro de uso.

- Tema: oficina noturna (redesign do artefato de design "Bigorna — redesign das telas"). Grafite quase preto (`--cor-fundo` #0D0B09) e brasa âmbar (`--cor-brasa` #FF9A1F) só no que importa: ação principal, foco e IA trabalhando.
- Use sempre os tokens de `tokens.css` (cor, espaço, raio, sombra, movimento). Nada de cor ou tamanho solto em componente.
- Grade de 8 px. No máximo três tamanhos de texto por tela. Hierarquia por peso e tamanho, não por cor.
- Interface em Inter; títulos em Space Grotesk (`--fonte-titulo`); código e terminal em JetBrains Mono.
- Movimento: animar `transform` e `opacity` (e sombra ou fundo só em efeito decorativo). Classes prontas em `styles/movimento.css` (prefixo `mv-`): entrada em cascata, brasa respirando, faíscas, martelo do hero, brilho na borda do card da IA.
- Loops decorativos só os do redesign (faíscas e martelo no hero, brilho no card com IA trabalhando). Tudo para com `prefers-reduced-motion`.
- Cor nova vira token nos dois temas; bordas e brilhos translúcidos usam `rgb(var(--borda-rgb) / N%)` e `rgb(var(--brasa-rgb) / N%)`.
- Foco de teclado sempre visível, com o halo âmbar (`--halo-foco`).
- Tom do texto: direto e caloroso, tema em pequenas doses ("Forjado" no lugar de "Concluído"). Sem trocadilho em toda tela.

## Convenções de código

- TypeScript strict. Sem `any`; prefira tipos explícitos nas fronteiras (IPC, props).
- Componentes React como funções nomeadas com tipo de retorno `React.JSX.Element`.
- Nomes de domínio em português (`Tela`, `Brasa`, `coluna`); APIs de bibliotecas como estão.
- Um componente por arquivo, em PascalCase.
- Comentários explicam o porquê, não o quê.

## Armadilhas conhecidas

- Overlays com `position: fixed` (painel do card, diálogos, faíscas) vão por `createPortal` para o `body`: a animação de entrada da `.tela` usa `transform` e prende o `fixed` dentro dela.
- Updaters de `setState` não podem ter efeito colateral (o StrictMode chama duas vezes). Gere ids fora do updater.
- Claude Code: `--mcp-config` expande `${VAR}` na URL e nos headers; hooks HTTP só expandem `$VAR` nos headers listados em `allowedEnvVars`, e a URL do hook não é expandida (vai literal no arquivo).
- O hook `SessionStart` por HTTP não chega; o evento de sessão é registrado quando o botão abre o Claude.
- Sessões abertas pela Bigorna sempre passam `--permission-mode` explícito (o do projeto; o padrão é `auto`, decisão do dono em 30/12/2026). Não oferecer modos que desligam a conferência (`bypassPermissions`, `dontAsk`).
- Skill nativa: `src/main/squad/*.md` entra no build por `?raw` e vai para `userData/claude/plugin` a cada início; as sessões usam `--plugin-dir` e `--append-system-prompt-file`. Nada é instalado no `~/.claude`. Ela é pública: nenhum nome, sistema ou caminho de empresa ali.
- Card por pedido: o hook `UserPromptSubmit` passa por `cardDoPedido` antes de tudo e devolve o card à IA em `additionalContext`. O main só abre card quando a aba não tem um (ou ele já está em Feito); se é tarefa nova na mesma conversa, quem decide é a IA, com `criar_card` e `comecar: true`. O card atual da aba está em `ia.ts` (`dadosDoTerminal`), não no `cardId` com que ela abriu nem em `BIGORNA_CARD_ID`. Bot, laudo de subagente e resposta curta ("sim") não abrem card.
- Evals: o juiz é `claude -p --model haiku --safe-mode` sem ferramentas, numa pasta vazia, com o turno pela entrada padrão. O turno vem dos hooks (nunca da transcrição do Claude) e passa por `mascarar` antes do banco. Reprovar exige trecho literal; lição passa por `recusaDaLicao` e por um segundo juiz antes do CLAUDE.md. Regras em `shared/evals.ts`, guia em `docs/evals.md`. Regex da máscara precisa de teto nos quantificadores (roda no main).
- O PowerShell da Bigorna abre com uma função `claude` (`argsComClaude` em `terminal.ts`, via `-NoExit -EncodedCommand`), que põe no `claude` digitado à mão as mesmas opções do botão. Subcomando (palavra solta), `--version`/`--help` e comando que já traz `--settings` passam direto.
- A status line da Bigorna (precisa de `node` no PATH) substitui a do usuário nas sessões abertas pelo app. Ela roda logo no início da sessão, então também marca a sessão como aberta.
- MCPs: no `.claude/settings.local.json` a Bigorna só muda `enabledMcpjsonServers`, `disabledMcpjsonServers` e `enableAllProjectMcpServers`; o main recusa mudança em qualquer outra chave. Do `~/.claude.json` saem só nome, tipo e alvo dos servidores (URL sem query), nunca env, headers ou dados da conta.
- Tema: `aplicarAparencia()` em `preferencias.ts` troca `data-tema` no `<html>` antes de qualquer efeito do React e avisa o terminal (`EVENTO_TEMA`), porque o xterm lê a paleta dos tokens em JS. Cor nova entra nos dois temas em `tokens.css`, com contraste AA conferido.
- Perfil nos eventos: o MCP e os hooks rodam dentro de `comPerfil` (AsyncLocalStorage em `kanban.ts`), e `registrarEvento` grava o perfil sozinho. Ação da IA fora de um pedido (ex.: ao fechar o terminal) precisa de `comPerfil` explícito.
- Automações (bots): `moverCard` emite `movido` só quando a coluna muda; o terminal emite `projeto-aberto` ao abrir; o horário é conferido a cada 30 s, só com o app aberto, e `armado_em` impede que bot criado ou religado depois da hora dispare no mesmo dia. O texto do agente ou o comando é montado no main e vale uma vez por `disparoId`; o renderer só abre a aba. Comando sempre pede confirmação (o main força). O agente precisa existir onde a sessão abre (no worktree, só o que foi commitado). O recado das tarefas sai de `src/shared/tarefas.ts`, igual na prévia e no disparo.
- Prévia: a `WebContentsView` fica por cima do HTML. Painel sobreposto novo precisa de `data-sobrepoe` na raiz (quando aberto), senão fica atrás da prévia.
- Atualização: `atualizacao.ts` só age no app empacotado; o renderer pede para procurar (preferência `procurarAtualizacao`). Sem certificado, `verifyUpdateCodeSignature: false`. Testar com cópia do `win-unpacked` e `app-update.yml` apontando para um feed local; nunca clicar em Atualizar nem fechar normalmente a instância de teste com versão baixada (instala por cima do app do usuário).
- Instalador: o `node-pty` sai de `prebuilds/win32-x64` em `app.asar.unpacked` (`npmRebuild: false`). O app instalado divide a pasta de dados e a trava de instância única com o `npm run dev`.
- Imagens: ilustrações de estado vazio em `src/renderer/src/assets/ilustracoes/` (PNG transparente, traço cinza quente que serve nos dois temas), usadas pelo componente `Ilustracao`. O ícone sai de `build/icon.ico`; a lateral do instalador é BMP de 24 bits, 164x314 (o NSIS não aceita PNG).
- Shift+Enter no terminal só vira quebra de linha (ESC + CR) com o Claude Code ativo na aba (pelos hooks ou pelo modo `?2031h` que ele liga ao abrir, o que cobre o `claude` digitado à mão); no shell puro segue Enter, porque o ESC apaga a linha do PSReadLine. Arquivo solto no terminal cola o caminho (`webUtils.getPathForFile` no preload).
- Projetos entram pelo + das abas de projeto no Terminal (Configurações só ajusta). Aba livre num projeto manda só o `projetoId` em `terminal.abrir`; pasta e modo de permissão saem do banco no main. Ctrl+Alt+←/→ troca de projeto (o terminal deixa a tecla passar).
- Métricas: `metricas.ts` lê o destino do movimento no texto do evento ("Movido para X (de Y)", "Forjado (de Y)"). Mudou esse texto em `moverCard`, mude `lerMovimento` junto. Gráficos são SVG à mão (sem biblioteca), com cores por classe no CSS.
- Sprint por projeto: `RecorteSprint` é 'todos', um id de projeto ou null (sem projeto). Projeto sem sprint próprio usa o geral (`projeto_id` nulo). `moverCard` ordena a coluna inteira: lista filtrada passa por `posicaoNaColuna` antes. A `FaixaProjetos` é a mesma do Terminal e cuida do Ctrl+Alt+←/→.
- Uso da IA: a última leitura dos limites fica em `uso_contas` (por perfil). Janela que já renovou depois da leitura mostra "renovou", nunca 0%.
- Conta: o refresh token vale uma vez (reusar derruba a sessão), por isso `acesso()` junta renovações simultâneas; só recusa do servidor desloga, falha de rede não. As boas-vindas aparecem só para banco recém-criado (marca `boas-vindas-conta` em `contadores`). Entrar, sair ou apagar a conta nunca toca no banco local.
- Atalhos de tela (Ctrl+1..9) saem de `ITENS` em `Sidebar.tsx`; o terminal deixa passar os mesmos números em `ATALHOS_DO_APP`.
- `navigator.clipboard.writeText` só funciona com gesto real do usuário. Ao testar por CDP, use `userGesture: true` no `Runtime.evaluate`.
- Checkpoints: commit solto em `refs/bigorna/checkpoints/` feito num índice temporário (`GIT_INDEX_FILE`), com não rastreados e sem ignorados; nunca mexe em HEAD, branch, índice real nem stash. Voltar troca só os arquivos (apaga o que não existia, dentro da raiz) e grava antes um checkpoint "antes de voltar". `git stash create` não serve: ignora não rastreados e o commit some no gc. Base de sessão aberta não entra na limpeza.
- Revisão: a base da tarefa sai no botão Abrir Claude Code e no hook `UserPromptSubmit` (o MCP segura a resposta até 4 s para a foto vir antes da IA mexer); o hook `Stop` abre o painel se algo mudou. Outras CLIs usam o botão Revisar ("Marcar o início"). Aprovar parcial faz `commit --only` dos caminhos e a nova base soma o aprovado.
- Colar no terminal (prompts, pedir ajuste) só com o modo 2004 ligado pelo programa da aba (`term.modes.bracketedPasteMode`): as CLIs ligam, o PowerShell não, e lá cada linha viraria comando. Por CDP o `Input.insertText` não chega ao xterm; escreva com `window.bigorna.terminal.escrever`.
- Prompts: a barra fica com as CLIs (nas três abre os comandos delas). A biblioteca abre por Ctrl+Shift+Espaço; atalho de prompt é sempre Ctrl+Shift+letra/número (F, C e V reservados), lido por `event.code`, e o terminal só deixa passar os que estão salvos (`definirAtalhosDePrompt`).
- Print no terminal: o Ctrl+V do xterm manda `^V` ao pty e não gera evento `paste`. O `PainelTerminal` segura a tecla, pergunta ao main (`imagens.colar`) e, sem imagem, escreve `\x16` (o PSReadLine e as CLIs colam o texto). A área de transferência do Electron 45 é assíncrona (`clipboard.read()`; não há `readImage`). Prints vão para `<pasta>/.bigorna/screenshots/`, que se ignora sozinha com `.bigorna/.gitignore` (`*`); o `.gitignore` da pessoa nunca é tocado. Apagar só nome no padrão `print-AAAAMMDD-HHMMSS-xxxxxx.png`.
- A CLI da aba sai da árvore de processos do pty (`processos.ts`, uma consulta CIM de ~600 ms), não do nome da aba. Como cada CLI recebe imagem fica em `shared/clisImagem.ts`; CLI sem jeito documentado ganha aviso, nunca falha calada.
- Ranks e skins: faixas em `shared/ranks.ts`, cores em `styles/skins.css`. A comemoração compara com `bigorna.rank.visto` no localStorage; sem valor salvo ela só grava (quem atualiza já com XP não ganha festa).
- Temas visuais: cores aplicadas como propriedades no `<html>` só no escuro; `aplicarAparencia` aplica antes de avisar o xterm. Tema novo precisa passar o contraste do teste. Ambientação em `AmbienteHero.tsx` e `styles/ambientes.css`, longe do texto do hero e parada com menos movimento.
- Oficina 3D: `OficinaViva.tsx` liga os dados reais à cena (IA trabalhando martela, esperando acena, digitar no terminal alimenta a fornalha). Ela é só um incremento: nada pode depender dela. Sem WebGL ou com a preferência `oficina3d` desligada, o `<html>` fica sem `data-oficina` e a Home volta ao hero antigo. Clicar num objeto abre a tela dele e não tem rótulo (é surpresa). O CSS dela precisa de `[data-tela='home']` ao mexer em `.hero`, que Evolução, Segurança e Métricas também usam. Luz nova por tema recompila os shaders e trava: mude só a cor. Medir quadros no Electron, não no navegador embutido. Não mudar o visual do Brás sem pedido.
- Notificações: regras em `shared/notificacoes.ts`. O texto é só frase fixa, título do card e projeto; nunca o `message` dos hooks (pode trazer o comando). O renderer conta ao main a sessão na tela (`avisos.informarTela`) e manda as preferências (`avisos.configurar`). O `id` do toast vira o Tag no Windows: a rajada reusa o id para trocar o toast na central em vez de somar. Nome e ícone vêm de `identidade.ts`: registra `DisplayName` e `IconUri` do ID do app em `HKCU\Software\Classes\AppUserModelId` (sem isso o Windows mostra "Electron"), e o `npm run dev` usa outro ID (`dev.bigorna.app.dev`) para não contaminar o instalado.
- Pop-up de avisos: segunda janela (transparente, `focusable: false`, `showInactive`). A janela principal sai de `janela.ts`, nunca de `getAllWindows()[0]`. O preload dele (`preload/aviso.ts`) importa só tipos: código comum entre dois preloads vira chunk, e preload em sandbox não carrega chunk. Ao testar: foto da tela precisa de `BitBlt` com `CAPTUREBLT` (janela em camadas), e `Page.captureScreenshot` trava com o pop-up escondido.
- Testes: `npm test` (`node --test` com type stripping e `test/carregador.mjs`); banco em `:memory:` e repositórios git temporários.
- Para testar, use uma instância separada: `npm run build` e depois `electron . --user-data-dir=<pasta temporária> --remote-debugging-port=9333`, dirigida por CDP. A instância do usuário pode estar rodando a própria sessão do Claude Code: nunca feche nem reinicie ela.

## Git

- Branches: `feat/...`, `fix/...`, `chore/...`, `docs/...`.
- Commits no estilo Conventional Commits, em português: `feat: adiciona coluna do Kanban`.
- Mudanças entram por pull request na `main`.

## Sempre

- Rodar `npm run build` antes de commitar.
- Manter este arquivo abaixo de 200 linhas; regras específicas de uma pasta vão em `.claude/rules/`.
- Perguntar antes de adicionar uma dependência nova e dizer por que ela é necessária.
- Testar no Windows (PowerShell 7) tudo que mexer com terminal, caminhos ou janela.

## Nunca

- Desligar `contextIsolation` ou `sandbox`, ou ligar `nodeIntegration`.
- Carregar conteúdo remoto na janela principal.
- Commitar `.env`, tokens ou credenciais.
- Implementar fases futuras sem pedido: o maior risco do projeto é tentar fazer tudo junto.
