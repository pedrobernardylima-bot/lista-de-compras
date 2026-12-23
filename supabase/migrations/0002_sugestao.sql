-- Moradores da casa, marcas de estoque, ajustes e itens adicionados à mão.
alter table public.casas add column adultos int check (adultos between 1 and 20),
  add column criancas int not null default 0 check (criancas between 0 and 20);

create table public.marcas (
  id bigint generated always as identity primary key,
  casa_id uuid not null default privado.minha_casa() references public.casas on delete cascade,
  produto text not null check (length(produto) <= 200),
  tipo text not null check (tipo in ('tenho', 'acabou')),
  data date not null
);
create table public.ajustes (
  casa_id uuid not null default privado.minha_casa() references public.casas on delete cascade,
  chave text not null check (length(chave) <= 200),
  categoria text check (length(categoria) <= 30),
  oculto boolean not null default false,
  primary key (casa_id, chave)
);
create table public.manuais (
  id bigint generated always as identity primary key,
  casa_id uuid not null default privado.minha_casa() references public.casas on delete cascade,
  nome text not null check (length(nome) between 1 and 80),
  unidade text not null check (unidade in ('kg', 'l', 'un')),
  consumo numeric(12,3) not null check (consumo > 0),
  data date not null
);
create index on public.marcas (casa_id);
create index on public.manuais (casa_id);

do $$
declare t text;
begin
  foreach t in array array['marcas', 'ajustes', 'manuais'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('create policy da_casa on public.%I for all to authenticated
      using (casa_id = (select privado.minha_casa())) with check (casa_id = (select privado.minha_casa()))', t);
  end loop;
end $$;

create function public.definir_moradores(adultos int, criancas int) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if privado.minha_casa() is null then raise exception 'Você ainda não tem uma casa.'; end if;
  update public.casas c set adultos = definir_moradores.adultos, criancas = definir_moradores.criancas
  where c.id = privado.minha_casa();
end $$;
revoke execute on function public.definir_moradores(int, int) from public, anon;
grant execute on function public.definir_moradores(int, int) to authenticated;
