-- MeuFisio 2.0, Fase 2b: turmas do Pilates. Uma aula é um atendimento de tipo 'aula' com turma_id.

create table public.turmas (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizacoes (id) on delete restrict,
  nome text not null check (char_length(nome) between 1 and 60),
  dia_semana int not null check (dia_semana between 0 and 6),
  hora text not null check (hora ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  duracao_min int not null default 50 check (duracao_min between 5 and 480),
  capacidade int not null check (capacidade between 1 and 30),
  profissional_id uuid references auth.users (id) on delete set null default auth.uid(),
  ativa boolean not null default true,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create index turmas_org_idx on public.turmas (org_id, ativa);

create table public.turma_alunos (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizacoes (id) on delete restrict,
  turma_id uuid not null references public.turmas (id) on delete restrict,
  paciente_id uuid not null references public.pacientes (id) on delete restrict,
  desde date not null default current_date,
  ate date,
  criado_em timestamptz not null default now()
);
create unique index turma_alunos_ativo_uk on public.turma_alunos (turma_id, paciente_id) where ate is null;

alter table public.atendimentos
  add column turma_id uuid references public.turmas (id) on delete restrict,
  add column reposicao_de uuid references public.atendimentos (id) on delete set null;
create unique index atendimentos_turma_aluno_uk on public.atendimentos (turma_id, paciente_id, inicio)
  where turma_id is not null;
create index atendimentos_turma_inicio_idx on public.atendimentos (turma_id, inicio) where turma_id is not null;

create trigger turmas_tocar before update on public.turmas
for each row execute function public.tocar_atualizado_em();
create trigger turmas_auditar after insert or update or delete on public.turmas
for each row execute function public.auditar();
create trigger turma_alunos_auditar after insert or update or delete on public.turma_alunos
for each row execute function public.auditar();

alter table public.turmas enable row level security;
alter table public.turma_alunos enable row level security;

create policy turmas_select on public.turmas for select to authenticated using (public.is_membro(org_id));
create policy turmas_insert on public.turmas for insert to authenticated with check (public.is_membro(org_id));
create policy turmas_update on public.turmas for update to authenticated
  using (public.is_membro(org_id)) with check (public.is_membro(org_id));
revoke delete on public.turmas from authenticated;
revoke update on public.turmas from authenticated;
grant update (nome, dia_semana, hora, duracao_min, capacidade, profissional_id, ativa) on public.turmas to authenticated;

create policy turma_alunos_select on public.turma_alunos for select to authenticated using (public.is_membro(org_id));
create policy turma_alunos_insert on public.turma_alunos for insert to authenticated
  with check (
    public.is_membro(org_id)
    and exists (select 1 from public.turmas t where t.id = turma_id and t.org_id = turma_alunos.org_id)
    and exists (select 1 from public.pacientes p where p.id = paciente_id and p.org_id = turma_alunos.org_id)
  );
create policy turma_alunos_update on public.turma_alunos for update to authenticated
  using (public.is_membro(org_id)) with check (public.is_membro(org_id));
revoke delete on public.turma_alunos from authenticated;
revoke update on public.turma_alunos from authenticated;
grant update (ate) on public.turma_alunos to authenticated;

revoke all on public.turmas, public.turma_alunos from anon;

-- atendimentos: a turma, quando houver, precisa ser da mesma organização.
drop policy atendimentos_insert on public.atendimentos;
create policy atendimentos_insert on public.atendimentos for insert to authenticated
  with check (
    public.is_membro(org_id)
    and exists (select 1 from public.pacientes p where p.id = paciente_id and p.org_id = atendimentos.org_id)
    and (turma_id is null or exists (select 1 from public.turmas t where t.id = turma_id and t.org_id = atendimentos.org_id))
  );

-- Capacidade: a aula ativa que passa das vagas da turma é recusada.
-- O lock serializa reposições simultâneas na última vaga.
create function public.checar_capacidade_aula() returns trigger
language plpgsql as $$
declare
  v_cap int;
  v_ocupadas int;
begin
  if new.turma_id is null or new.status = 'cancelado' then return new; end if;
  if tg_op = 'UPDATE' and not (old.status = 'cancelado' or new.inicio is distinct from old.inicio) then
    return new;
  end if;
  perform pg_advisory_xact_lock(hashtextextended(new.turma_id::text || new.inicio::text, 0));
  select capacidade into v_cap from public.turmas where id = new.turma_id;
  select count(*) into v_ocupadas from public.atendimentos
    where turma_id = new.turma_id and inicio = new.inicio and status <> 'cancelado' and id <> new.id;
  if v_ocupadas >= v_cap then
    raise exception 'Aula sem vaga' using errcode = 'P0001';
  end if;
  return new;
end;
$$;
create trigger atendimentos_capacidade before insert or update of status, inicio on public.atendimentos
for each row execute function public.checar_capacidade_aula();
