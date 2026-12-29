# Ranking global: como ligar

O app já está pronto. Falta o projeto no Supabase que guarda as contas. Enquanto `src/main/contaServidor.ts` estiver vazio, a Bigorna esconde a tela de boas-vindas e a aba Ranking.

## 1. Criar o projeto

1. Em [supabase.com](https://supabase.com), crie um projeto (região São Paulo).
2. Em **SQL Editor**, cole o conteúdo de `supabase/ranking.sql` e rode.

## 2. Ligar o login do GitHub

1. No GitHub, em **Settings → Developer settings → OAuth Apps**, registre um app:
   - Homepage URL: o endereço do repositório.
   - Authorization callback URL: `https://<ref-do-projeto>.supabase.co/auth/v1/callback`.
2. Gere um **client secret**.
3. No Supabase, em **Authentication → Providers → GitHub**, ligue o provedor e cole o Client ID e o secret. O secret fica só lá, nunca no repositório.
4. Em **Authentication → URL Configuration → Redirect URLs**, adicione `http://127.0.0.1:*/conta`.
5. Em **Authentication → Providers → Email**, desligue o provedor: o app só usa GitHub, e com ele ligado qualquer um cria contas em série para o ranking.

## 3. Apontar o app

Em `src/main/contaServidor.ts`, preencha `url` (`https://<ref-do-projeto>.supabase.co`) e `chave` (a **publishable**, `sb_publishable_...`). Ela é pública e pode ir para o Git. A `secret` e a `service_role` nunca.

Para testar sem mexer no arquivo, no PowerShell:

```powershell
$env:BIGORNA_CONTA_URL = 'https://<ref>.supabase.co'; $env:BIGORNA_CONTA_CHAVE = 'sb_publishable_...'; npm run dev
```

O app instalado ignora essas variáveis.

## O que sai da máquina

- Só depois do login e de a pessoa escolher **Entrar no ranking**: nome escolhido, XP e número de cards forjados.
- O Supabase guarda também o que o login do GitHub devolve (e-mail, nome de usuário, avatar). Isso não aparece para ninguém no app.
- Cards, projetos, sprints e código nunca saem. A conta não sincroniza nada entre computadores.
- **Apagar conta** remove o login e a linha do ranking.

## Limites conhecidos

- **O XP é calculado no computador de cada um**, então quem quiser consegue inflar o próprio número. O servidor só recusa valores impossíveis (cada card vale de 10 a 60). Para tirar alguém, marque `bloqueado` na tabela `contas`.
- Vale o maior XP já publicado: reabrir um card ou entrar num computador novo não derruba a posição.
- No plano grátis, o Supabase pausa projetos sem uso.
