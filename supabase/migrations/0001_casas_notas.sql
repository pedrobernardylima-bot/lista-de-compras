-- Casa compartilhada, notas salvas e itens. Leitura só para membros; escrita só pelas funções.
create table public.casas (
  id uuid primary key default gen_random_uuid(),
  nome text not null check (length(nome) between 1 and 60),
  criada_em timestamptz not null default now()
);
create table public.membros (
  casa_id uuid not null references public.casas on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  primary key (casa_id, user_id),
  unique (user_id) -- na primeira versão, cada pessoa tem uma casa
);
create table public.convites (
  token uuid primary key default gen_random_uuid(),
  casa_id uuid not null references public.casas on delete cascade,
  expira_em timestamptz not null default now() + interval '7 days'
);
create table public.notas (
  id uuid primary key default gen_random_uuid(),
  casa_id uuid not null references public.casas on delete cascade,
  chave text not null check (chave ~ '^[0-9]{44}$'),
  cnpj text generated always as (substr(chave, 7, 14)) stored,
  mercado text not null default '',
  data date not null,
  total numeric(12,2) not null,
  criada_por uuid not null references auth.users,
  criada_em timestamptz not null default now(),
  unique (casa_id, chave)
);
create table public.itens (
  id bigint generated always as identity primary key,
  nota_id uuid not null references public.notas on delete cascade,
  codigo text not null,
  nome text not null,
  unidade text not null check (unidade in ('kg', 'l', 'un')),
  consumo numeric(12,3) not null check (consumo > 0),
  total numeric(12,2) not null,
  preco numeric(12,2) generated always as (round(total / consumo, 2)) stored -- por kg, litro ou unidade
);
create index on public.itens (nota_id);
create index on public.itens (codigo);
create index on public.notas (criada_por);
create index on public.convites (casa_id);

create schema if not exists privado;
create function privado.minha_casa() returns uuid
language sql stable security definer set search_path = '' as
$$ select casa_id from public.membros where user_id = (select auth.uid()) $$;
grant usage on schema privado to authenticated;
revoke execute on function privado.minha_casa() from public;
grant execute on function privado.minha_casa() to authenticated;

alter table public.casas enable row level security;
alter table public.membros enable row level security;
alter table public.convites enable row level security;
alter table public.notas enable row level security;
alter table public.itens enable row level security;

revoke all on public.casas, public.membros, public.convites, public.notas, public.itens from anon, authenticated;
grant select on public.casas, public.membros, public.notas, public.itens to authenticated;

create policy ver_casa on public.casas for select to authenticated using (id = (select privado.minha_casa()));
create policy ver_membros on public.membros for select to authenticated using (casa_id = (select privado.minha_casa()));
create policy ver_notas on public.notas for select to authenticated using (casa_id = (select privado.minha_casa()));
create policy ver_itens on public.itens for select to authenticated using
  (exists (select 1 from public.notas n where n.id = nota_id and n.casa_id = (select privado.minha_casa())));

create function public.criar_casa(nome text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare nova uuid;
begin
  if auth.uid() is null then raise exception 'Entre com sua conta.'; end if;
  insert into public.casas (nome) values (trim(criar_casa.nome)) returning id into nova;
  insert into public.membros (casa_id, user_id) values (nova, auth.uid());
  return nova;
end $$;

create function public.criar_convite() returns uuid
language plpgsql security definer set search_path = '' as $$
declare casa uuid := privado.minha_casa(); novo uuid;
begin
  if casa is null then raise exception 'Você ainda não tem uma casa.'; end if;
  insert into public.convites (casa_id) values (casa) returning token into novo;
  return novo;
end $$;

create function public.entrar_na_casa(convite uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare casa uuid;
begin
  if auth.uid() is null then raise exception 'Entre com sua conta.'; end if;
  select casa_id into casa from public.convites where token = convite and expira_em > now();
  if casa is null then raise exception 'Convite inválido ou vencido.'; end if;
  if privado.minha_casa() = casa then return; end if;
  if privado.minha_casa() is not null then raise exception 'Você já participa de outra casa.'; end if;
  insert into public.membros (casa_id, user_id) values (casa, auth.uid());
end $$;

-- Salva a nota e devolve, para cada item, a compra anterior dele no mesmo mercado.
create function public.salvar_nota(chave text, mercado text, data date, total numeric, itens jsonb)
returns table (codigo text, preco_anterior numeric, data_anterior date)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare casa uuid := privado.minha_casa(); nova uuid;
begin
  if casa is null then raise exception 'Você ainda não tem uma casa.'; end if;
  if jsonb_array_length(salvar_nota.itens) not between 1 and 500 then raise exception 'Nota sem itens.'; end if;
  insert into public.notas (casa_id, chave, mercado, data, total, criada_por)
  values (casa, salvar_nota.chave, salvar_nota.mercado, salvar_nota.data, salvar_nota.total, auth.uid())
  on conflict (casa_id, chave) do nothing returning id into nova;
  if nova is null then raise exception 'Essa nota já foi salva.'; end if;
  insert into public.itens (nota_id, codigo, nome, unidade, consumo, total)
  select nova, i.codigo, i.nome, i.unidade, i.consumo, i.total
  from jsonb_to_recordset(salvar_nota.itens) as i(codigo text, nome text, unidade text, consumo numeric, total numeric);

  return query
  select atual.codigo, antes.preco, antes.data
  from public.itens atual
  join lateral (
    select i.preco, n.data from public.itens i join public.notas n on n.id = i.nota_id
    where n.casa_id = casa and n.cnpj = substr(salvar_nota.chave, 7, 14) and n.id <> nova
      and i.codigo = atual.codigo and i.unidade = atual.unidade and n.data <= salvar_nota.data
    order by n.data desc, n.criada_em desc limit 1
  ) antes on true
  where atual.nota_id = nova;
end $$;

revoke execute on function public.criar_casa(text), public.criar_convite(), public.entrar_na_casa(uuid),
  public.salvar_nota(text, text, date, numeric, jsonb) from public, anon;
grant execute on function public.criar_casa(text), public.criar_convite(), public.entrar_na_casa(uuid),
  public.salvar_nota(text, text, date, numeric, jsonb) to authenticated;
