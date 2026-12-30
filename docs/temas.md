# Como criar um tema da Bigorna

Um tema muda as cores do app (sobre o tema escuro) e a ambientação da Home. É um arquivo JSON, sem código: dá para criar um e mandar por pull request.

## Passo a passo

1. Copie um tema parecido com o que você quer, de `src/renderer/src/temas/`, para `src/renderer/src/temas/<id>.json`. O nome do arquivo precisa ser o `id`.
2. Mude as cores e os textos.
3. Rode `npm test`. O teste de temas confere o formato e mede o contraste de cada cor e diz quais pares ficaram abaixo do mínimo.
4. Rode `npm run dev`, escolha o tema em Configurações → Preferências → Tema da oficina e olhe a Home, o Sprint e o Terminal.
5. Abra o pull request com uma foto da Home e do Terminal.

## Formato

```json
{
  "id": "floresta",
  "nome": "Floresta",
  "descricao": "Uma frase sobre o clima do tema.",
  "autor": "Seu nome ou @usuario",
  "ambiente": "nenhum",
  "periodo": null,
  "cores": {
    "--cor-fundo": "#0b100c",
    "--cor-brasa": "#7fd18b",
    "--brasa-rgb": "127 209 139"
  }
}
```

- `id`: letras minúsculas, números e hífen.
- `ambiente`: o cenário da Home. Pode ser `nenhum`, `lava`, `neve`, `fogos`, `morcegos`, `ovos` ou `coracoes`. Ele também decora a oficina 3D: objetos no canto, chapéus do Brás e do robô, cor da luz e o que cai no ar. Um cenário novo precisa de código (`oficina/enfeites.ts` para o 3D; `AmbienteHero.tsx` e `styles/ambientes.css` para a Home sem 3D), então vem num PR próprio.
- `periodo`: `null` para um tema que só entra quando alguém escolhe. Para entrar sozinho numa data, use `{ "tipo": "fixo", "inicio": "MM-DD", "fim": "MM-DD" }` (o fim pode cair no ano seguinte) ou `{ "tipo": "pascoa", "antes": 7, "depois": 1 }` (dias antes e depois do Domingo de Páscoa).
- `cores`: só tokens de cor de `src/renderer/src/styles/tokens.css` (`--cor-*`, `--ansi-*`, `--diff-*`, `--terminal-*` e os canais `--borda-rgb`, `--brasa-rgb`, `--info-rgb`). O que você não puser fica igual ao tema escuro. Valores aceitos: `#rrggbb`, `rgb(r g b / n%)` e, nos canais, `"r g b"`.

## Contraste

O teste mede as cores finais (as do escuro mais as do tema) e exige:

| O quê | Sobre | Mínimo |
| --- | --- | --- |
| `--cor-texto` | fundo, superfícies, campo e terminal | 7:1 |
| texto secundário, texto apagado e `--cor-brasa-rotulo` | fundo e superfícies | 4,5:1 |
| `--cor-sobre-brasa` (texto dos botões) | `--cor-brasa` | 4,5:1 |
| as 14 cores ANSI do terminal | `--cor-terminal` | 4,5:1 |
| `--ansi-preto-claro` | `--cor-terminal` | 3:1 |

Se mudar a brasa, mude junto `--brasa-rgb` (brilhos e bordas), `--cor-brasa-rotulo` (texto em destaque) e `--cor-sobre-brasa`.

## O que um tema não muda

Fonte, espaço, raio, movimento e o tema claro. No tema claro só a ambientação da Home aparece, porque as cores dos temas são medidas sobre o fundo escuro.
