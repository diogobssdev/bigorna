-- Conta e ranking global da Bigorna.
-- Cole no SQL Editor do Supabase e rode uma vez (pode rodar de novo sem perder dados).
-- Guia completo em docs/ranking.md.
--
-- Ninguém lê nem escreve na tabela direto: a chave que vai no app é pública,
-- então tudo passa pelas funções abaixo, que só mexem na linha de quem está logado.

create table if not exists public.contas (
  id uuid primary key references auth.users (id) on delete cascade,
  nome text not null check (char_length(nome) between 2 and 30 and nome = btrim(nome) and nome !~ '[[:cntrl:]]'),
  xp integer not null default 0 check (xp between 0 and 1000000),
  cards integer not null default 0 check (cards between 0 and 100000),
  -- Entrar no ranking é escolha: só depois de a pessoa confirmar o nome.
  visivel boolean not null default false,
  -- Moderação: marque à mão no painel do Supabase para tirar alguém do ranking.
  bloqueado boolean not null default false,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

create index if not exists contas_por_xp on public.contas (xp desc) where visivel and not bloqueado;

alter table public.contas enable row level security;
revoke all on public.contas from anon, authenticated;

-- A conta de quem chama; na primeira vez, cria com o nome de usuário do GitHub.
create or replace function public.minha_conta()
returns table (nome text, visivel boolean)
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then
    raise exception 'Entre na sua conta primeiro' using errcode = '42501';
  end if;
  insert into public.contas (id, nome)
  select u.id,
    case when u.apelido ~ '^[A-Za-z0-9-]{2,30}$' then u.apelido else 'Ferreiro' end
  from (select id, raw_user_meta_data ->> 'user_name' as apelido from auth.users where id = auth.uid()) u
  on conflict (id) do nothing;
  return query select c.nome, c.visivel from public.contas c where c.id = auth.uid();
end $$;

create or replace function public.salvar_perfil(p_nome text, p_visivel boolean)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  if char_length(btrim(p_nome)) not between 2 and 30 or p_nome ~ '[[:cntrl:]]' then
    raise exception 'O nome precisa ter de 2 a 30 caracteres';
  end if;
  update public.contas set nome = btrim(p_nome), visivel = p_visivel, atualizado_em = now() where id = auth.uid();
end $$;

-- O XP é calculado na máquina da pessoa, então isto confere só se o número é
-- possível (cada card vale de 10 a 60). greatest: entrar num computador novo,
-- com a oficina vazia, não apaga o XP que já estava no ranking.
create or replace function public.publicar_xp(p_xp integer, p_cards integer)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_xp is null or p_cards is null or p_cards not between 0 and 100000
    or p_xp > 1000000 or p_xp not between p_cards * 10 and p_cards * 60 then
    raise exception 'XP inválido';
  end if;
  update public.contas
  set xp = greatest(xp, p_xp), cards = greatest(cards, p_cards), atualizado_em = now()
  where id = auth.uid() and visivel;
end $$;

-- Os 100 primeiros e, se estiver fora deles, a linha de quem chama.
create or replace function public.ranking()
returns table (posicao integer, nome text, xp integer, cards integer, voce boolean)
language sql stable security definer set search_path = '' as $$
  select r.posicao, r.nome, r.xp, r.cards, r.id = auth.uid()
  from (
    select c.id, c.nome, c.xp, c.cards,
      (rank() over (order by c.xp desc))::integer as posicao,
      row_number() over (order by c.xp desc, c.criado_em) as linha
    from public.contas c
    where c.visivel and not c.bloqueado
  ) r
  where auth.uid() is not null and (r.linha <= 100 or r.id = auth.uid())
  order by r.linha
$$;

-- Apaga o login e, em cascata, a linha do ranking.
create or replace function public.apagar_conta()
returns void
language sql security definer set search_path = '' as $$
  delete from auth.users where id = auth.uid()
$$;

revoke execute on function public.minha_conta(), public.salvar_perfil(text, boolean),
  public.publicar_xp(integer, integer), public.ranking(), public.apagar_conta() from public, anon;
grant execute on function public.minha_conta(), public.salvar_perfil(text, boolean),
  public.publicar_xp(integer, integer), public.ranking(), public.apagar_conta() to authenticated;
