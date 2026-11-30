-- MeuFisio 2.0, Fase 3: prontuário eletrônico (evolução SOAP, adendos) e uso de IA.

create table public.evolucoes (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizacoes (id) on delete restrict,
  paciente_id uuid not null references public.pacientes (id) on delete restrict,
  atendimento_id uuid not null unique references public.atendimentos (id) on delete restrict,
  subjetivo text not null default '' check (char_length(subjetivo) <= 4000),
  objetivo text not null default '' check (char_length(objetivo) <= 4000),
  avaliacao text not null default '' check (char_length(avaliacao) <= 4000),
  plano text not null default '' check (char_length(plano) <= 4000),
  dor smallint check (dor between 0 and 10),
  condutas text[] not null default '{}' check (cardinality(condutas) <= 20),
  origem text not null default 'manual' check (origem in ('manual', 'ia')),
  assinada_em timestamptz,
  assinada_por uuid references auth.users (id) on delete set null,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  -- Assinar exige algum campo SOAP preenchido.
  constraint evolucoes_assinada_tem_conteudo check (
    assinada_em is null
    or btrim(subjetivo) <> '' or btrim(objetivo) <> '' or btrim(avaliacao) <> '' or btrim(plano) <> ''
  )
);
create index evolucoes_paciente_idx on public.evolucoes (paciente_id, criado_em desc);

create table public.adendos (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizacoes (id) on delete restrict,
  evolucao_id uuid not null references public.evolucoes (id) on delete restrict,
  texto text not null check (char_length(texto) between 1 and 2000),
  autor_id uuid default auth.uid() references auth.users (id) on delete set null,
  criado_em timestamptz not null default now()
);
create index adendos_evolucao_idx on public.adendos (evolucao_id, criado_em);

create table public.uso_ia (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizacoes (id) on delete cascade,
  tipo text not null check (tipo in ('evolucao')),
  tokens_entrada int not null default 0 check (tokens_entrada >= 0),
  tokens_saida int not null default 0 check (tokens_saida >= 0),
  criado_em timestamptz not null default now()
);
create index uso_ia_org_idx on public.uso_ia (org_id, criado_em);

-- Assinatura: data e autor vêm do servidor; depois de assinada a evolução não muda.
create function public.proteger_evolucao() returns trigger
language plpgsql as $$
begin
  if tg_op = 'UPDATE' and old.assinada_em is not null then
    raise exception 'Evolução assinada não pode ser alterada' using errcode = 'P0001';
  end if;
  if new.assinada_em is not null then
    new.assinada_em := now();
    new.assinada_por := auth.uid();
  else
    new.assinada_por := null;
  end if;
  return new;
end;
$$;
create trigger evolucoes_proteger before insert or update on public.evolucoes
for each row execute function public.proteger_evolucao();
create trigger evolucoes_tocar before update on public.evolucoes
for each row execute function public.tocar_atualizado_em();
create trigger evolucoes_auditar after insert or update or delete on public.evolucoes
for each row execute function public.auditar();
create trigger adendos_auditar after insert or update or delete on public.adendos
for each row execute function public.auditar();

alter table public.evolucoes enable row level security;
alter table public.adendos enable row level security;
alter table public.uso_ia enable row level security;

create policy evolucoes_select on public.evolucoes for select to authenticated using (public.is_membro(org_id));
create policy evolucoes_insert on public.evolucoes for insert to authenticated
  with check (
    public.is_membro(org_id)
    and exists (select 1 from public.pacientes p where p.id = paciente_id and p.org_id = evolucoes.org_id)
    and exists (
      select 1 from public.atendimentos a
      where a.id = atendimento_id and a.org_id = evolucoes.org_id and a.paciente_id = evolucoes.paciente_id
    )
  );
create policy evolucoes_update on public.evolucoes for update to authenticated
  using (public.is_membro(org_id)) with check (public.is_membro(org_id));
revoke delete on public.evolucoes from authenticated;
revoke update on public.evolucoes from authenticated;
grant update (subjetivo, objetivo, avaliacao, plano, dor, condutas, origem, assinada_em) on public.evolucoes to authenticated;

create policy adendos_select on public.adendos for select to authenticated using (public.is_membro(org_id));
create policy adendos_insert on public.adendos for insert to authenticated
  with check (
    public.is_membro(org_id)
    and exists (
      select 1 from public.evolucoes e
      where e.id = evolucao_id and e.org_id = adendos.org_id and e.assinada_em is not null
    )
  );
revoke update, delete on public.adendos from authenticated;

create policy uso_ia_select on public.uso_ia for select to authenticated using (public.is_membro(org_id));
create policy uso_ia_insert on public.uso_ia for insert to authenticated with check (public.is_membro(org_id));
revoke update, delete on public.uso_ia from authenticated;

revoke all on public.evolucoes, public.adendos, public.uso_ia from anon;

insert into public.config_app (chave, valor) values ('ia_limite_mensal', '100'::jsonb) on conflict do nothing;
