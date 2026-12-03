-- Tabelas base do MeuFisio v1.

create table public.perfis (
  id uuid primary key references auth.users (id) on delete cascade,
  nome_exibicao text,
  plano text not null default 'gratuito',
  papel text not null default 'estudante' check (papel in ('estudante', 'revisor', 'admin')),
  termos_aceitos_em timestamptz,
  criado_em timestamptz not null default now()
);

create table public.config_app (
  chave text primary key,
  valor jsonb not null,
  criado_em timestamptz not null default now()
);
insert into public.config_app (chave, valor) values ('cadastro_publico', 'false'::jsonb);

create table public.convites (
  codigo text primary key,
  criado_por uuid references auth.users (id) on delete set null,
  email text,
  usado_por uuid references auth.users (id) on delete set null,
  usado_em timestamptz,
  expira_em timestamptz not null,
  criado_em timestamptz not null default now()
);

create table public.liberacoes (
  item text primary key,
  liberado boolean not null default false,
  criado_em timestamptz not null default now()
);

create table public.revisoes (
  item text primary key,
  hash text not null,
  revisado_por uuid references auth.users (id) on delete set null,
  revisado_em timestamptz,
  criado_em timestamptz not null default now()
);

create table public.sugestoes (
  id uuid primary key default gen_random_uuid(),
  item text not null,
  texto text not null check (char_length(texto) between 3 and 2000),
  autor uuid not null references auth.users (id) on delete cascade,
  aplicada boolean not null default false,
  criado_em timestamptz not null default now()
);

create table public.videos (
  teste_id text primary key,
  youtube_id text not null check (youtube_id ~ '^[A-Za-z0-9_-]{11}$'),
  atualizado_por uuid references auth.users (id) on delete set null,
  criado_em timestamptz not null default now()
);

create table public.casos (
  id uuid primary key,
  usuario_id uuid not null references auth.users (id) on delete cascade,
  numero int not null,
  tipo text check (tipo in ('investigacao', 'avaliacao')),
  sexo text check (sexo in ('M', 'F', 'outro')),
  idade int check (idade between 0 and 120),
  queixa text not null default '' check (char_length(queixa) <= 1000),
  regiao_id text,
  lado text check (lado in ('direito', 'esquerdo', 'central')),
  diagnostico_id text,
  estado jsonb not null,
  resultado jsonb,
  versao_conteudo text not null,
  status text not null default 'em_investigacao' check (status in ('em_investigacao', 'confirmado')),
  principal_id text,
  hipotese_final text,
  red_flag boolean not null default false,
  anotacoes text not null default '' check (char_length(anotacoes) <= 5000),
  revisao int not null default 1,
  atualizado_em timestamptz not null default now(),
  criado_em timestamptz not null default now(),
  queixa_tsv tsvector generated always as (to_tsvector('portuguese', queixa)) stored,
  unique (usuario_id, numero)
);
create index casos_queixa_tsv_idx on public.casos using gin (queixa_tsv);

-- numero = max+1 por usuário (lock consultivo evita corrida entre inserções).
create function public.atribuir_numero_caso() returns trigger
language plpgsql
set search_path = public
as $$
begin
  perform pg_advisory_xact_lock(hashtext(new.usuario_id::text));
  select coalesce(max(numero), 0) + 1 into new.numero
    from public.casos where usuario_id = new.usuario_id;
  return new;
end;
$$;

create trigger casos_atribuir_numero
before insert on public.casos
for each row execute function public.atribuir_numero_caso();
