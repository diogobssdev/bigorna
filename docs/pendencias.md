# Pendências

O que ficou de fora do trabalho autônomo de 14/12/2026 (branch `feat/mcp-local`), em ordem de prioridade. Cada item diz o porquê.

## Para você decidir ou fazer

- [ ] **Revisar e subir a branch.** Os commits estão só na sua máquina, em `feat/mcp-local`. Nada foi enviado ao GitHub e nenhum PR foi aberto: isso espera a sua permissão.
- [ ] **Instalar o PowerShell 7**: `winget install Microsoft.PowerShell`. Sem ele a Bigorna cai no Windows PowerShell 5.1, que funciona mas é mais lento e tem acentuação pior.
- [ ] **Testar o arrastar e soltar com o mouse de verdade.** Os testes automáticos moveram cards pelo teclado (`Alt+→`) e pela API; o arrasto foi testado só por código.
- [ ] **Confirmar as dependências novas**: `@modelcontextprotocol/sdk` (você aprovou) e `zod` 4, que já vinha instalado pelo SDK e foi fixado no `package.json` porque o código importa direto dele. Nenhuma outra dependência entrou.
- [ ] **Modo de permissão do Claude Code.** As sessões que a Bigorna abre usam `--permission-mode default` (sempre pede antes de editar ou rodar comando). Falta uma opção em Configurações para escolher outro modo por projeto, com aviso claro.

## Fase 1 e 2: acabamento

- [ ] **Hook `SessionStart` não chega por HTTP** no Claude Code 2.1.346. Hoje o status começa em "esperando" só depois do primeiro prompt. Vale testar de novo em versões novas ou trocar por hook `command` que faça o POST.
- [ ] **Worktree por card**: criar um `git worktree` por card ao começar, para rodar dois cards em paralelo sem conflito. Precisa de cuidado com limpeza e com repositório sujo.
- [ ] **Painel de uso** (tokens e limite da conta) lendo a status line do Claude Code.
- [ ] **Perfis de conta** com `CLAUDE_CONFIG_DIR` (conta pessoal e da empresa) e o arquivo de passagem de contexto entre sessões.
- [ ] **Durações do modo foco configuráveis** (hoje 25 + 5 fixos) e estatística de blocos por dia na Home.
- [ ] **Tema claro, material Mica do Windows 11, ligaduras e escolha de fonte do terminal.**
- [ ] **Prévia embutida** de app web (`WebContentsView`) ao lado do terminal: exige afrouxar a regra de conteúdo remoto com uma janela separada, então precisa de desenho de segurança antes.

## Fase 3: agentes e automações

- [ ] **Automações** (ex.: "ao mover para Em revisão, rodar o agente revisor"). O item "Automações" na barra lateral está como "Em breve".
- [ ] **Agente revisor com explicação didática** e **diário do dia** gerado a partir dos eventos dos cards. Os subagentes já podem ser criados na tela Contexto da IA; falta disparar automaticamente.
- [ ] **Escopo de usuário** no Contexto da IA (`~/.claude/CLAUDE.md` e agentes pessoais). Hoje a tela só edita arquivos dentro das pastas de projeto cadastradas, de propósito.
- [ ] **Conferir os agentes gerados no Claude Code de verdade.** O arquivo segue o formato da documentação (frontmatter com `name`, `description`, `tools`, `model`), mas não houve uma sessão real chamando um agente criado pela Bigorna.

## Fases 4 a 7

- [ ] **Fase 4, estúdio visual** com prévia e notas para a IA.
- [ ] **Fase 5, integrações Azure DevOps e Jira.** Os tokens precisam ir para o `safeStorage`; antes disso, decidir se os dados da empresa no SQLite também serão criptografados (hoje o banco local não é criptografado, o que é aceitável só enquanto os cards são do próprio usuário).
- [ ] **Fase 6, evolução**: a primeira versão (XP por tamanho e stack, hábitos e evidências) está pronta. Faltam metas por nível, exportar evidências para avaliação de desempenho e sugestão de estudo a partir das revisões.
- [ ] **Fase 7, instalador**: empacotar o `node-pty` (binário nativo fora do `asar`), assinatura de código e atualização automática.

## Notas do teste

- O banco de teste foi apagado no fim. Ao abrir, a Bigorna cria os três cards de boas-vindas de novo.
- O teste de ponta a ponta usou o Claude Code de verdade num card deste repositório: ele moveu o card, criou subtarefas e os comandos apareceram na linha do tempo.
- A gravação do Contexto da IA foi testada contra caminhos fora do projeto (`../`, caminho absoluto, junção apontando para fora): todos recusados.
