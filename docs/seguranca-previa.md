# Desenho de segurança: prévia embutida

A prévia mostra, ao lado do terminal, o servidor de desenvolvimento do projeto (ex.: `http://localhost:5173`). Esse servidor roda código que a Bigorna não controla: o do projeto e o das dependências dele, que podem estar comprometidas. A prévia trata esse conteúdo como um site qualquer da internet. Ela nunca é parte do app.

## Ameaças consideradas

1. A página da prévia tenta falar com a Bigorna: IPC, `window.bigorna` ou o servidor local do MCP e dos hooks.
2. A página tenta sair do sandbox: Node, arquivos, outros processos.
3. A página navega, ou redireciona, para um site de fora e se passa por uma tela da Bigorna.
4. A página baixa arquivos, abre janelas, pede câmera, microfone, notificações ou área de transferência.
5. A página lê o que a janela principal guarda: cookies, localStorage, cache.
6. A página manda dados da máquina para fora: carrega scripts ou envia requisições a servidores remotos.
7. O renderer da Bigorna, comprometido, usa a prévia para abrir endereços arbitrários ou arquivos locais.

## Decisões

| # | Decisão | Por quê |
| --- | --- | --- |
| 1 | `WebContentsView` própria, não `<webview>` e não iframe | `webviewTag` continua desligado; iframe herdaria a CSP e a origem do app. |
| 2 | Sem preload, com `sandbox`, `contextIsolation` e sem `nodeIntegration` | A página não tem `window.bigorna` nem IPC. O `assertTrustedSender` também recusaria: a origem não é do app. |
| 3 | Sessão separada em memória (`partition: 'bigorna-previa'`, sem `persist:`) | Não divide cookies, storage nem cache com a janela principal, e nada fica gravado em disco. |
| 4 | Só `http:` em `localhost`, `127.0.0.1` ou `[::1]`, sem usuário e senha na URL | A prévia serve para o servidor local; `file:` ficaria de fora do sandbox de origem e passaria por `isAppUrl`. |
| 5 | A URL é validada no main, no `abrir` e em toda navegação e redirecionamento (`will-navigate`, `will-redirect`, `will-frame-navigate`) | O renderer só sugere a URL; quem decide é o main. Um destino de fora é bloqueado; se for `https:`, abre no navegador do sistema, como os outros links. |
| 6 | Toda requisição da sessão passa por `webRequest.onBeforeRequest`: só endereços locais (`http`, `ws`) e `data:`/`blob:`; o resto é cancelado | Nada sai da máquina pela prévia: CDN, fontes remotas e analytics da página ficam bloqueados. É o "só endereços locais" valendo também para os recursos. |
| 7 | Toda permissão negada (`setPermissionRequestHandler`, `setPermissionCheckHandler`, `setDevicePermissionHandler`), downloads cancelados (`will-download`) e `window.open` negado | A prévia é para ver a tela, não para usar recursos da máquina. |
| 8 | O servidor local da Bigorna continua com token e recusa qualquer `Origin` | Uma página local que tente chamar o MCP ou os hooks não tem o token, e o `Origin` dela é recusado. |
| 9 | O renderer manda só a URL, o retângulo onde desenhar e os pedidos de recarregar e fechar; o main confere os números e limita o retângulo à janela | O renderer não ganha nenhum poder novo além de pedir um endereço local. |
| 10 | Uma prévia por janela, destruída ao fechar | Não sobra processo nem sessão rodando escondida. |

## O que fica de fora, de propósito

- **`https` local:** certificados de desenvolvimento costumam ser autoassinados, e aceitar erro de certificado abriria uma brecha. Fica para quando alguém precisar.
- **Recursos remotos na página:** um projeto que carrega fontes ou scripts de CDN vai aparecer quebrado na prévia. É o preço de nada sair da máquina; o navegador do sistema continua disponível para ver a página completa.
- **DevTools da prévia:** não abre pelo app. Para depurar, use o navegador.

## Limite conhecido

A `WebContentsView` é desenhada por cima do HTML da janela. Enquanto um painel sobreposto estiver aberto (painel do card, paleta, revisão de diff, aviso de automação), a prévia se esconde e volta quando ele fecha. Os painéis se marcam com `data-sobrepoe`.
