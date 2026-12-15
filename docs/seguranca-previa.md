# Desenho de segurança: prévia embutida

A prévia mostra, ao lado do terminal, o servidor de desenvolvimento do projeto (ex.: `http://localhost:5173`) ou um arquivo do disco (HTML, imagem, SVG, texto), aberto pelo caminho. Esse servidor roda código que a Bigorna não controla: o do projeto e o das dependências dele, que podem estar comprometidas. A prévia trata esse conteúdo como um site qualquer da internet. Ela nunca é parte do app.

## Ameaças consideradas

1. A página da prévia tenta falar com a Bigorna: IPC, `window.bigorna` ou o servidor local do MCP e dos hooks.
2. A página tenta sair do sandbox: Node, arquivos, outros processos.
3. A página navega, ou redireciona, para um site de fora e se passa por uma tela da Bigorna.
4. A página baixa arquivos, abre janelas, pede câmera, microfone, notificações ou área de transferência.
5. A página lê o que a janela principal guarda: cookies, localStorage, cache.
6. A página manda dados da máquina para fora: carrega scripts ou envia requisições a servidores remotos.
7. O renderer da Bigorna, comprometido, usa a prévia para abrir endereços arbitrários.
8. Um HTML aberto do disco lê outros arquivos da máquina (no Electron, `file://` é uma origem só e o `fetch` entre arquivos funciona).
9. Um arquivo solto na janela principal vira a página dela e ganha o preload.

## Decisões

| # | Decisão | Por quê |
| --- | --- | --- |
| 1 | `WebContentsView` própria, não `<webview>` e não iframe | `webviewTag` continua desligado; iframe herdaria a CSP e a origem do app. |
| 2 | Sem preload, com `sandbox`, `contextIsolation` e sem `nodeIntegration` | A página não tem `window.bigorna` nem IPC. O `assertTrustedSender` também recusaria: a origem não é do app. |
| 3 | Sessão separada em memória (`partition: 'bigorna-previa'`, sem `persist:`) | Não divide cookies, storage nem cache com a janela principal, e nada fica gravado em disco. |
| 4 | `http:` em `localhost`, `127.0.0.1` ou `[::1]`, sem usuário e senha na URL, ou um arquivo local: caminho absoluto ou `file:///` sem host, que precisa existir e ser arquivo | A prévia serve para o servidor local e para ver um arquivo. `file://servidor` e `\\servidor` ficam de fora: abrir um compartilhamento de rede mandaria credenciais do Windows. A sessão da prévia não tem preload, então `isAppUrl` aceitar `file:` não dá IPC a ela. |
| 5 | A URL é validada no main, no `abrir` e em toda navegação e redirecionamento (`will-navigate`, `will-redirect`, `will-frame-navigate`) | O renderer só sugere a URL; quem decide é o main. Um destino de fora é bloqueado; se for `https:`, abre no navegador do sistema, como os outros links. |
| 6 | Toda requisição da sessão passa por `webRequest.onBeforeRequest`: só endereços locais (`http`, `ws`), `data:`/`blob:` e `file:` dentro da pasta do arquivo aberto; o resto é cancelado | Nada sai da máquina pela prévia: CDN, fontes remotas e analytics da página ficam bloqueados. É o "só endereços locais" valendo também para os recursos. |
| 7 | Toda permissão negada (`setPermissionRequestHandler`, `setPermissionCheckHandler`, `setDevicePermissionHandler`), downloads cancelados (`will-download`) e `window.open` negado | A prévia é para ver a tela, não para usar recursos da máquina. |
| 8 | O servidor local da Bigorna continua com token e recusa qualquer `Origin` | Uma página local que tente chamar o MCP ou os hooks não tem o token, e o `Origin` dela é recusado. |
| 9 | O renderer manda só a URL, o retângulo onde desenhar e os pedidos de recarregar e fechar; o main confere os números e limita o retângulo à janela | O renderer não ganha nenhum poder novo além de pedir um endereço local. |
| 10 | Uma prévia por janela, destruída ao fechar | Não sobra processo nem sessão rodando escondida. |
| 11 | `file:` fica preso à pasta do arquivo aberto pelo campo de endereço (e às de dentro), nos recursos e na navegação; abrir um endereço `http` não libera arquivo nenhum | O HTML carrega as próprias imagens, CSS e scripts, mas não lê `C:\Windows\win.ini` nem `~/.ssh`, nem navega para fora da pasta. Só a pessoa, pelo campo, escolhe outra pasta. |
| 12 | A janela principal só navega para o próprio `index.html`; o renderer cancela soltar arquivo fora dos alvos (terminal e barra da prévia) | Soltar um HTML na janela não troca o app por ele (ameaça 9). |

## O que fica de fora, de propósito

- **`https` local:** certificados de desenvolvimento costumam ser autoassinados, e aceitar erro de certificado abriria uma brecha. Fica para quando alguém precisar.
- **Recursos remotos na página:** um projeto que carrega fontes ou scripts de CDN vai aparecer quebrado na prévia. É o preço de nada sair da máquina; o navegador do sistema continua disponível para ver a página completa.
- **DevTools da prévia:** não abre pelo app. Para depurar, use o navegador.
- **PDF:** o visualizador de PDF do Chromium precisa de `plugins`, que ficam desligados. Abra no navegador.
- **Abrir um arquivo na raiz do disco** (`C:\pagina.html`) libera o disco inteiro para aquela página. É escolha de quem digitou; vale a mesma regra de nada sair da máquina.

## Limite conhecido

A `WebContentsView` é desenhada por cima do HTML da janela. Enquanto um painel sobreposto estiver aberto (painel do card, paleta, revisão de diff, aviso de automação), a prévia se esconde e volta quando ele fecha. Os painéis se marcam com `data-sobrepoe`.
