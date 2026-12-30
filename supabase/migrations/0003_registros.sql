-- Registro de erros e acertos da casa, para medir e consultar depois.
create table public.registros (
  id bigint generated always as identity primary key,
  casa_id uuid not null default privado.minha_casa() references public.casas on delete cascade,
  data date not null,
  tipo text not null check (tipo in ('acerto', 'sobrou', 'faltou', 'leitura', 'outro')),
  produto text check (length(produto) <= 200),
  nome text check (length(nome) <= 200),
  detalhe text check (length(detalhe) <= 500),
  versao text check (length(versao) <= 20),
  criado_em timestamptz not null default now(),
  -- um toque repetido no mesmo dia conta uma vez; anotações sem produto não se misturam
  unique (casa_id, data, tipo, produto)
);
alter table public.registros enable row level security;
revoke all on public.registros from anon, authenticated;
grant select, insert, delete on public.registros to authenticated;
create policy da_casa on public.registros for all to authenticated
  using (casa_id = (select privado.minha_casa())) with check (casa_id = (select privado.minha_casa()));
