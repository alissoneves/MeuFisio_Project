-- MeuFisio 2.0: organizações (consultório, clínica ou estúdio), membros e auditoria.

create table public.organizacoes (
  id uuid primary key default gen_random_uuid(),
  nome text not null check (char_length(nome) between 2 and 120),
  segmento text not null check (segmento in ('domiciliar', 'clinica', 'pilates')),
  documento text,
  crefito text,
  telefone text,
  cidade text,
  logo_path text,
  config jsonb not null default '{}'::jsonb,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

create table public.membros (
  org_id uuid not null references public.organizacoes (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  papel text not null check (papel in ('dono', 'profissional', 'recepcao')),
  criado_em timestamptz not null default now(),
  primary key (org_id, user_id)
);
create index membros_user_idx on public.membros (user_id);

create table public.auditoria (
  id bigint generated always as identity primary key,
  org_id uuid not null,
  user_id uuid,
  tabela text not null,
  registro_id uuid,
  acao text not null,
  em timestamptz not null default now()
);
create index auditoria_org_em_idx on public.auditoria (org_id, em desc);

-- Pertence à organização? (security definer evita recursão de RLS em membros.)
create function public.is_membro(p_org uuid) returns boolean
language sql stable security definer
set search_path = public
as $$
  select exists (
    select 1 from public.membros where org_id = p_org and user_id = auth.uid()
  );
$$;
revoke all on function public.is_membro(uuid) from public, anon;
grant execute on function public.is_membro(uuid) to authenticated;

create function public.tocar_atualizado_em() returns trigger
language plpgsql
as $$
begin
  new.atualizado_em := now();
  return new;
end;
$$;

-- Trilha de auditoria: quem, o quê e quando. Toda tabela auditada tem org_id e id.
create function public.auditar() returns trigger
language plpgsql security definer
set search_path = public
as $$
declare
  v_linha jsonb := to_jsonb(coalesce(new, old));
begin
  insert into public.auditoria (org_id, user_id, tabela, registro_id, acao)
  values ((v_linha ->> 'org_id')::uuid, auth.uid(), tg_table_name, (v_linha ->> 'id')::uuid, tg_op);
  return coalesce(new, old);
end;
$$;

create trigger organizacoes_tocar before update on public.organizacoes
for each row execute function public.tocar_atualizado_em();

-- Cria a organização do usuário logado e o torna dono. Uma organização por usuário na v1.
create function public.criar_organizacao(
  p_nome text, p_segmento text, p_crefito text, p_telefone text, p_cidade text
) returns uuid
language plpgsql security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_id uuid;
begin
  if v_user is null then
    raise exception 'Não autenticado.' using errcode = 'P0001';
  end if;
  if char_length(trim(coalesce(p_nome, ''))) not between 2 and 120 then
    raise exception 'Informe o nome do consultório.' using errcode = 'P0001';
  end if;
  if p_segmento is null or p_segmento not in ('domiciliar', 'clinica', 'pilates') then
    raise exception 'Segmento inválido.' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.membros where user_id = v_user) then
    raise exception 'Você já tem um consultório.' using errcode = 'P0001';
  end if;

  insert into public.organizacoes (nome, segmento, crefito, telefone, cidade)
  values (trim(p_nome), p_segmento, nullif(trim(p_crefito), ''), nullif(trim(p_telefone), ''), nullif(trim(p_cidade), ''))
  returning id into v_id;

  insert into public.membros (org_id, user_id, papel) values (v_id, v_user, 'dono');
  return v_id;
end;
$$;
revoke all on function public.criar_organizacao(text, text, text, text, text) from public, anon;
grant execute on function public.criar_organizacao(text, text, text, text, text) to authenticated;

alter table public.organizacoes enable row level security;
alter table public.membros enable row level security;
alter table public.auditoria enable row level security;

create policy organizacoes_select on public.organizacoes for select to authenticated
  using (public.is_membro(id));
create policy organizacoes_update on public.organizacoes for update to authenticated
  using (public.is_membro(id)) with check (public.is_membro(id));
revoke insert, delete on public.organizacoes from authenticated;
revoke update on public.organizacoes from authenticated;
grant update (nome, documento, crefito, telefone, cidade, logo_path, config) on public.organizacoes to authenticated;

create policy membros_select on public.membros for select to authenticated
  using (public.is_membro(org_id));
revoke insert, update, delete on public.membros from authenticated;

create policy auditoria_select on public.auditoria for select to authenticated
  using (public.is_membro(org_id));
revoke insert, update, delete on public.auditoria from authenticated;
