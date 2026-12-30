# Pendências

O que ficou de fora do trabalho autônomo de 14/12/2026 (branch `feat/mcp-local`) e dos pacotes 1 a 7 de 15/12/2026 (branch `feat/pacote-1`), em ordem de prioridade. Cada item diz o porquê. O mesmo backlog está em cards no Kanban da própria Bigorna (CARD-6 a CARD-21).

## Pacote 1 (15/12/2026), em revisão

- [x] **Passagem de contexto por card** e ferramentas MCP `contexto_do_card` e `atualizar_passagem` (CARD-6).
- [x] **Modo de permissão por projeto**: Pedir sempre, Planejar antes ou Aceitar edições (CARD-7).
- [x] **Git worktree por card**, opcional por projeto, em `<repo>.worktrees/<card>` na branch `bigorna/<card>` (CARD-8).
- [x] **Painel de uso** pela status line: contexto e custo por aba, limites de 5 h e 7 dias na Home, custo no card ao fechar (CARD-9).
- [x] **Preferências**: faíscas, fonte e tamanho do terminal, durações do pomodoro (CARD-10).
- [ ] **Ver o painel de uso numa sessão real.** Foi testado com dados simulados no formato da documentação. Sem `node` no PATH a status line não é instalada.
- [ ] **A status line da Bigorna substitui a sua** nas sessões abertas pelo app. Se você usa uma própria, dá para encadear as duas depois.

## Pacote 2 (15/12/2026), em revisão

- [x] **Tela Segurança** (Ctrl+7): o que está ligado, modo de cada projeto, ferramentas de cada subagente (as que mudam a máquina em destaque) e o registro recente do que a IA e a Bigorna fizeram em todos os cards, com filtros (CARD-14).
- [x] **Diário de bordo** (Ctrl+4): cards mexidos e seus commits do dia (autor = `user.email` do git, todas as branches) e rascunho da daily para copiar. Nada sai da máquina sem você colar (CARD-16).
- [ ] **Atalhos renumerados**: Diário entrou em Ctrl+4 e Segurança em Ctrl+7; Contexto foi para Ctrl+5, Evolução para Ctrl+6 e Configurações para Ctrl+8.
- [ ] **Rascunho da daily por IA**: hoje o texto sai só dos eventos, sem IA. Um resumo escrito pelo Claude fica para quando houver automações.

## Pacote 3 (15/12/2026), em revisão

- [x] **Gerenciador de MCPs** na aba MCPs do Contexto da IA: lista os servidores do `.mcp.json` com estado (ligado, desligado, pergunta ao abrir), liga e desliga pelo `.claude/settings.local.json`, adiciona e remove servidores, sempre com prévia do diff. Servidores de usuário e locais aparecem só para leitura (CARD-13).
- [x] **Tema claro e Mica** em Configurações → Preferências: Escuro, Claro ou Seguir o Windows, e Material Mica (só Windows 11). O terminal troca de paleta na hora. Todos os pares de texto do tema claro passam AA (4,5:1); a brasa do plano (#C26A00) dava 3,5:1 como texto, então a brasa clara é #A65400 (CARD-17).
- [ ] **Ver a Mica com os próprios olhos.** O main confirma que ela ligou e a interface fica transparente onde deve, mas o teste automático não fotografa o material do Windows.
- [ ] **Claude Code no tema claro**: ele tem o próprio tema. Com a Bigorna clara, use `/theme` no Claude Code e escolha um tema claro.
- [ ] **Texto apagado do tema escuro** (#7D7268) dá 3,5 a 3,8:1 sobre o fundo, abaixo do AA para texto pequeno. Não mexi porque muda o visual que você aprovou; clarear para algo como #968A7E resolveria.
- [ ] **Ver o liga e desliga num Claude Code de verdade.** O formato segue a documentação de settings (`enabledMcpjsonServers` e `disabledMcpjsonServers`), mas não houve uma sessão real conferindo.

## Pacote 4 (15/12/2026), em revisão

- [x] **Perfis de conta** em Configurações: cada perfil é um nome e uma pasta usada como `CLAUDE_CONFIG_DIR` (nova em `~/.claude-<nome>` ou uma existente). O perfil é escolhido no painel do card; trocar com sessão aberta fecha a aba antiga e abre uma nova que lê a passagem. Eventos da IA e do sistema guardam o perfil, e a linha do tempo mostra quando o card passou por mais de um. Limites de uso na Home ficam por perfil (CARD-11).
- [x] **Revisor mentor** pronto no construtor de agentes: revisa o diff, explica o conceito de cada sugestão e o que estudar. Só lê e roda git (CARD-15).
- [ ] **Fazer /login em cada perfil novo.** A Bigorna nunca toca no login; a primeira sessão de um perfil pede o login do próprio Claude Code.
- [ ] **Ver a troca de perfil com o Claude Code de verdade.** O ambiente do shell, a marca de perfil nos eventos (MCP e hooks) e a tela foram testados; uma sessão real com duas contas, não.

## Pacote 5 (15/12/2026), em revisão

- [x] **Automações** (Ctrl+7): quando um card for para uma coluna, se for de um projeto e movido por você ou pela IA, então rodar um subagente do projeto (aba nova do card, no modo de permissão do projeto) ou comentar. Confirmação ligada por padrão, limite por dia e registro de cada disparo (CARD-12).
- [ ] **Atalhos renumerados de novo**: Automações em Ctrl+7, Segurança em Ctrl+8, Configurações em Ctrl+9.
- [ ] **Rodar o revisor mentor de verdade por uma regra.** O pedido chega certo ao `claude` (testado com um executável falso); a revisão de um diff real não.
- [ ] **Agente no worktree**: com worktree ligado, o agente precisa estar commitado. A regra avisa no registro quando não está.
- [ ] **Mais gatilhos** (subtarefa concluída, card parado) e ações (mover card, avisar no Teams) ficam para depois. Horário e abrir projeto entraram na Oficina v2.

## Pacote 6 (15/12/2026), em revisão

- [x] **Matriz júnior → pleno** na Evolução: técnica, autonomia, qualidade e colaboração, três critérios observáveis por eixo, cada um com meta, estado (atingido, no caminho, poucos dados) e os cards que contam a favor. Exporta matriz e evidências em Markdown pelo seletor do Windows (CARD-20).
- [ ] **Revisar as metas.** Os números (por exemplo, 80% dos cards com critérios, 3 cards G) são um ponto de partida; vale calibrar com quem te acompanha.
- [ ] **Checagens dependem dos hooks**: "roda testes ou checagens" só enxerga comandos que o Claude Code rodou pelos hooks; o que você roda à mão no terminal não conta.

## Pacote 7 (15/12/2026), em revisão

- [x] **Prévia embutida isolada** (botão Prévia no Terminal): `WebContentsView` sem preload, sessão própria em memória, só `http` local, toda requisição para fora cancelada, navegação e redirecionamento para fora bloqueados, permissões e downloads negados. Some quando há painel por cima ou em outra tela (CARD-19).
- [ ] **Revisar o desenho de segurança** em `docs/seguranca-previa.md` (o card pede revisão).
- [ ] **Páginas que usam CDN aparecem quebradas** na prévia, de propósito. Se isso atrapalhar, a decisão de liberar hosts remotos é sua.

- [x] **Instalador do Windows** (`npm run dist`, CARD-21): NSIS x64 por usuário, `node-pty` em `app.asar.unpacked` (o binário de `prebuilds/win32-x64`, sem recompilar), sem os binários de macOS, ARM e `.pdb`. Testado: instalação silenciosa, terminal no app instalado com o `conpty.node` do pacote e desinstalação limpa.
- [ ] **Certificado de assinatura de código.** Sem ele o SmartScreen avisa. Comprar (ou usar o Azure Trusted Signing) é decisão sua; a configuração já lê `CSC_LINK` e `CSC_KEY_PASSWORD`.
- [x] **Atualização automática** (`electron-updater`, GitHub Releases): procura ao abrir e a cada 4 h (ligada por padrão, por escolha sua; desliga em Configurações), baixa em segundo plano e avisa quando está pronta. Testado com um feed local: a 0.1.0 achou a 0.2.0, baixou, conferiu o sha512 e mostrou o aviso. O clique em Atualizar (instalação silenciosa e reabrir) não foi testado aqui para não sobrescrever o app instalado.
- [ ] **Primeiro release no GitHub.** `npm run release` com `GH_TOKEN` e publicar o rascunho.
- [x] **Ícone próprio.** `build/icon.ico` (16 a 256 px) no app e no instalador, `resources/icon.png` na janela do `npm run dev` e a lateral do instalador em `build/instalador-lateral.bmp`.

## Oficina v2 (15/12/2026), branch feat/oficina-v2

- [x] **Abas de projeto no Terminal**: faixa com os projetos, + para adicionar pasta, Ctrl+Alt+←/→ troca de projeto. Configurações só ajusta.
- [x] **Métricas do Sprint**: resumo em cima do quadro e aba Métricas com burndown em pontos (P=1, M=2, G=3), ritmo por dia e semana, tempo médio por coluna e quem criou cada card. Sprint configurável (início e duração, "Novo sprint").
- [x] **Segurança redesenhada**: resumo do dia, "Precisa da sua atenção" e linha do tempo com filtros e ícones por tipo.
- [x] **Evolução**: radar de competências (hoje e há 30 dias), XP no tempo com as subidas de nível e trilha com marcos.
- [x] **Bots nas Automações**: gatilhos num horário, ao abrir um projeto e ao mover um card; ações mandar as tarefas do dia (notificação do Windows e recado no app), chamar um agente, rodar um comando (sempre com confirmação) e comentar. Construtor com prévia, quatro modelos prontos e cartão por bot com liga/desliga e última execução. As regras antigas viram bots "ao mover um card".
- [ ] **Bots de horário só rodam com o app aberto.** Se o app abrir depois da hora, o bot roda uma vez naquele dia.
- [ ] **Notificação do Windows no app instalado**: no `npm run dev` ela aparece com o nome do Electron; conferir nome e ícone no instalador.
- [ ] **Métricas antigas**: o tempo por coluna depende do texto dos eventos de movimento; cards movidos antes deste pacote contam igual, mas sprints só existem a partir do primeiro "Novo sprint".

## Checkpoints, revisão e prompts (19/12/2026), branch feat/checkpoints-revisao-prompts

- [x] **Checkpoints** por projeto em `refs/bigorna/checkpoints/` (sem tocar no histórico), linha do tempo no Terminal, voltar com confirmação e desfazer, checkpoint à mão, limpeza dos últimos N (Configurações) e oferta de `git init`.
- [x] **Painel de revisão** ao fim da tarefa (hook `Stop` do Claude Code) ou pelo botão Revisar: diff unificado ou lado a lado, aprovar tudo ou parte (commit), desfazer, pedir ajuste. O card vai para Feito ou A fazer e guarda commit e checkpoint.
- [x] **Biblioteca de prompts** com pacote inicial, variáveis, atalhos, escopo global ou por projeto, importar e exportar.
- [ ] **Codex e Gemini sem adaptador de fim de tarefa.** A documentação confirma o `notify` (evento `agent-turn-complete`) e hooks no Codex, e o hook `AfterAgent` no Gemini CLI (que a própria documentação diz ter sido substituído pelo Antigravity CLI em 18/06/2026). Hoje essas CLIs usam o botão Revisar; ligar os hooks delas é fase nova.
- [ ] **Ver o fim de tarefa com o Claude Code de verdade.** Os hooks `UserPromptSubmit` e `Stop` foram testados com pedidos HTTP no formato da documentação, mandados de dentro do terminal da Bigorna; uma sessão real, não.
- [ ] **Importar e exportar pela interface.** O seletor do Windows não é dirigível pelo teste automático; o formato e as regras estão cobertos pelos testes.
- [ ] **Refs de checkpoints ficam no repositório** quando o projeto sai da Bigorna. Apagar à mão: `git for-each-ref --format="%(refname)" refs/bigorna/ | git update-ref --stdin` com `delete` na frente de cada linha.
- [ ] **Arquivo grande não ignorado** deixa o checkpoint lento (ele entra no objeto do git). O `.gitignore` do projeto é respeitado.
- [ ] **Dois projetos adicionados no mesmo milissegundo** teriam o mesmo id (`p<Date.now()>`). Não acontece pelo seletor, mas um id com parte aleatória resolveria.

## Para você decidir ou fazer

- [ ] **Revisar e subir a branch.** Os commits estão só na sua máquina, em `feat/mcp-local`. Nada foi enviado ao GitHub e nenhum PR foi aberto: isso espera a sua permissão.
- [ ] **Instalar o PowerShell 7**: `winget install Microsoft.PowerShell`. Sem ele a Bigorna cai no Windows PowerShell 5.1, que funciona mas é mais lento e tem acentuação pior.
- [ ] **Testar o arrastar e soltar com o mouse de verdade.** Os testes automáticos moveram cards pelo teclado (`Alt+→`) e pela API; o arrasto foi testado só por código.
- [ ] **Confirmar as dependências novas**: `@modelcontextprotocol/sdk` (você aprovou) e `zod` 4, que já vinha instalado pelo SDK e foi fixado no `package.json` porque o código importa direto dele. Nenhuma outra dependência entrou.

## Fase 1 e 2: acabamento

- [ ] **Hook `SessionStart` não chega por HTTP** no Claude Code 2.1.346. Contornado: a status line roda no início da sessão e marca o status como "esperando".
- [ ] **Estatística de blocos do modo foco por dia** na Home.
- [x] **Ligaduras no terminal**: o renderizador DOM do xterm já deixa o Chromium desenhar as ligaduras; ficou só o liga e desliga com prévia. O `@xterm/addon-ligatures` não entrou: ele lê arquivos de fonte do sistema, o que o renderer em sandbox não pode. Se um dia o terminal usar o renderizador WebGL, as ligaduras precisam ser revistas.
- [x] **Prévia embutida** ao lado do terminal (pacote 7), seguindo `docs/seguranca-previa.md`.

## Print, skins e temas (19/12/2026), branch `feat/print-skins-temas`

- [x] **Colar print no terminal**: Ctrl+V com imagem salva em `.bigorna/screenshots/` e mostra a miniatura; Enter põe o caminho no pedido, Esc descarta. Texto segue colando como antes. Arrastar uma imagem também abre a bandeja. Prints com mais de 7 dias somem sozinhos.
- [x] **Skins da bigorna** por rank (Ferro, Prata 250, Ouro 750, Diamante 1500, Esmeralda 3000 XP), escolha entre as desbloqueadas e comemoração ao subir.
- [x] **Temas**: Oficina, Lava, Natal, Ano Novo, Halloween, Páscoa e Dia dos Namorados, com datas automáticas, tema fixo e guia em `docs/temas.md`.
- [ ] **Codex e imagens**: a documentação diz que dá para colar imagem no composer e usar `-i`, mas não diz se um caminho colado vira anexo. A Bigorna cola o caminho e avisa. Conferir com o Codex de verdade.
- [ ] **Gemini CLI e imagens**: a documentação só fala de `@` para texto e pastas, e diz que o Gemini CLI foi substituído pelo Antigravity CLI em 18/06/2026 para parte dos usuários. A Bigorna avisa e oferece colar o caminho mesmo assim.
- [ ] **Arrastar imagem pela interface** não foi testado de ponta a ponta (o CDP não arrasta arquivo com facilidade); a parte do main está nos testes e o colar foi testado no app.
- [ ] **Prints de worktree** só são limpos quando alguém cola ali de novo, ou quando a pasta é a de um projeto cadastrado.
- [ ] **Ver o tema claro com cada tema sazonal**: no claro só a ambientação muda, por decisão; se quiserem cores sazonais no claro, cada tema precisa de um bloco de cores claro medido à parte.

## Notificações (20/12/2026), branch `feat/notificacoes`

- [x] **Avisos** de IA esperando (permissão ou pergunta), tarefa pronta (com "Abrir revisão" se mudou arquivos), card movido sem ser por você e erro (hook `StopFailure` e shell que fecha com código diferente de 0). Só fora de foco ou com o terminal da tarefa fora da tela; rajadas de 4 s viram um aviso; contador no ícone da barra de tarefas.
- [x] **Pop-up da Bigorna** no canto de cima, no tema ativo, com som curto opcional; cala no Não Perturbe do Windows.
- [x] **Configurações**: cada tipo, toast, pop-up, som, silenciar no modo foco e Silenciar por um tempo.
- [ ] **Banner do toast no Windows**: no teste os toasts chegaram à central, mas o balão não apareceu na tela. Conferir com o app instalado e, se preciso, em Configurações do Windows → Notificações → Bigorna → Mostrar banners.
- [ ] **Fim de tarefa e espera no Codex e no Gemini**: só o erro de saída do shell vale para eles; os eventos (`notify` do Codex, hooks do Gemini) ficam para a fase das outras CLIs.
- [ ] **Som** testado só no código (WebAudio); não foi ouvido no teste automático.
- [ ] **Não Perturbe do Windows 11**: o pop-up usa `SHQueryUserNotificationState` (só o estado 5 avisa). Conferir se o botão Não Perturbe do Windows 11 muda esse estado na sua máquina.

## Sprint por projeto, uso e ranking (29/12/2026), branch `feat/sprint-uso-ranking`

- [x] **Sprint por projeto**: abas como as do Terminal, card novo nasce no projeto da aba, métricas e ciclo próprios.
- [x] **Uso da IA na barra lateral**: 5 horas e semana, guardado entre sessões.
- [x] **Conta e ranking global** com GitHub, boas-vindas só para quem é novo e dados locais intactos.
- [x] **Projeto no Supabase** criado, `ranking.sql` aplicado e `src/main/contaServidor.ts` preenchido.
- [x] **GitHub ligado e e-mail desligado** no Supabase.
- [x] **Login com o GitHub de verdade**: testado em 29/12/2026 numa instância separada com banco vazio (entrar, escolher o nome, aparecer no ranking).
- [ ] **Funções pagas**: o README promete "gratuito, sem função paga". Rever o texto antes de cobrar por algo.

## Evals, ai-squad e modo automático (30/12/2026), branch `feat/evals-e-squad`

- [x] **Evals da IA**: nota por resposta, painel na Segurança, parecer da pessoa e lições no CLAUDE.md. Testado com o Claude Code real.
- [x] **ai-squad nativo** em toda sessão, como plugin.
- [x] **Modo automático** como padrão; projetos em "Pedir sempre" passam a ele na atualização.
- [x] **Card por pedido**: todo pedido no Claude Code abre ou continua um card. Testado com o Claude Code real.
- [ ] **Card por pedido no Codex e no Gemini**: sem hooks, a Bigorna não vê o pedido deles.
- [ ] **Revisão com duas tarefas na mesma aba**: sem aprovar a primeira, o diff das duas aparece junto e a aprovação vai para o card atual.
- [ ] **Worktree por card**: a lição vai para o CLAUDE.md da pasta do projeto; o worktree só a vê depois do commit.
- [ ] **Codex e Gemini**: sem os hooks do Claude Code, as respostas deles não são avaliadas.
- [ ] **Calibrar o juiz**: juntar pareceres da pessoa e conferir a concordância antes de confiar na taxa.

## Fase 3: agentes e automações

- [x] **Automações** ao mudar de coluna (pacote 5), num horário e ao abrir um projeto (Oficina v2).
- [x] **Disparar agentes automaticamente**: o revisor mentor roda por uma regra das Automações (pacote 5).
- [ ] **Escopo de usuário** no Contexto da IA (`~/.claude/CLAUDE.md` e agentes pessoais). Hoje a tela só edita arquivos dentro das pastas de projeto cadastradas, de propósito.
- [ ] **Conferir os agentes gerados no Claude Code de verdade.** O arquivo segue o formato da documentação (frontmatter com `name`, `description`, `tools`, `model`), mas não houve uma sessão real chamando um agente criado pela Bigorna.

## Fases 4 a 7

- [ ] **Fase 4, estúdio visual**: a prévia isolada existe; faltam as notas para a IA sobre a tela.
- [ ] **Fase 5, integrações Azure DevOps e Jira.** Os tokens precisam ir para o `safeStorage`; antes disso, decidir se os dados da empresa no SQLite também serão criptografados (hoje o banco local não é criptografado, o que é aceitável só enquanto os cards são do próprio usuário).
- [ ] **Fase 6, evolução**: a primeira versão (XP por tamanho e stack, hábitos e evidências) está pronta. Faltam metas por nível, exportar evidências para avaliação de desempenho e sugestão de estudo a partir das revisões.
- [x] **Fase 7, instalador** (pacote 7): `npm run dist` gera o NSIS com o `node-pty` fora do `asar`. Atualização automática pronta; falta assinatura (certificado).

## Notas do teste

- O banco de teste foi apagado no fim. Ao abrir, a Bigorna cria os três cards de boas-vindas de novo.
- O teste de ponta a ponta usou o Claude Code de verdade num card deste repositório: ele moveu o card, criou subtarefas e os comandos apareceram na linha do tempo.
- A gravação do Contexto da IA foi testada contra caminhos fora do projeto (`../`, caminho absoluto, junção apontando para fora): todos recusados.
