-- Biblioteca de exercícios com busca no YouTube: categorias por organização, metadados do vídeo e
-- lista de exercícios para o próximo atendimento de cada paciente.

create table public.categorias_exercicio (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizacoes (id) on delete cascade,
  nome text not null check (length(nome) between 1 and 40),
  termos text not null check (length(termos) between 1 and 120),
  criado_em timestamptz not null default now()
);
create unique index categorias_exercicio_nome_idx on public.categorias_exercicio (org_id, lower(nome));

-- Exercícios vindos do YouTube não têm região, objetivo nem nível: as checagens valem só quando preenchidos.
alter table public.exercicios alter column regiao drop not null;
alter table public.exercicios alter column objetivo drop not null;
alter table public.exercicios alter column nivel drop not null;
alter table public.exercicios
  add column categoria_id uuid references public.categorias_exercicio (id),
  add column canal text check (length(canal) <= 100),
  add column duracao_seg integer check (duracao_seg > 0);
create index exercicios_categoria_idx on public.exercicios (org_id, categoria_id);

-- Um vídeo ativo por organização: dos duplicados antigos, só o mais recente continua ativo
-- (desativar só esconde da biblioteca; programas existentes seguem usando o exercício).
update public.exercicios e set ativo = false
where e.ativo and e.youtube_id is not null
  and exists (
    select 1 from public.exercicios o
    where o.org_id = e.org_id and o.youtube_id = e.youtube_id and o.ativo
      and (o.criado_em, o.id) > (e.criado_em, e.id)
  );
create unique index exercicios_video_ativo_idx on public.exercicios (org_id, youtube_id)
  where ativo and youtube_id is not null;

create table public.exercicios_paciente (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizacoes (id) on delete cascade,
  paciente_id uuid not null references public.pacientes (id),
  exercicio_id uuid not null references public.exercicios (id),
  observacao text check (length(observacao) <= 300),
  criado_por uuid references auth.users (id) default auth.uid(),
  criado_em timestamptz not null default now(),
  unique (paciente_id, exercicio_id)
);
create index exercicios_paciente_idx on public.exercicios_paciente (org_id, paciente_id, criado_em);

alter table public.categorias_exercicio enable row level security;
alter table public.exercicios_paciente enable row level security;
revoke all on public.categorias_exercicio, public.exercicios_paciente from anon, authenticated;

create policy categorias_select on public.categorias_exercicio for select to authenticated using (public.is_membro(org_id));
create policy categorias_insert on public.categorias_exercicio for insert to authenticated with check (public.is_membro(org_id));
create policy categorias_update on public.categorias_exercicio for update to authenticated
  using (public.is_membro(org_id)) with check (public.is_membro(org_id));
create policy categorias_delete on public.categorias_exercicio for delete to authenticated using (public.is_membro(org_id));
grant select on public.categorias_exercicio to authenticated;
grant insert (org_id, nome, termos) on public.categorias_exercicio to authenticated;
grant update (nome, termos) on public.categorias_exercicio to authenticated;
grant delete on public.categorias_exercicio to authenticated;

-- A categoria de um exercício tem de ser da mesma organização.
drop policy exercicios_insert on public.exercicios;
drop policy exercicios_update on public.exercicios;
create policy exercicios_insert on public.exercicios for insert to authenticated
  with check (
    public.is_membro(org_id)
    and (categoria_id is null or exists (select 1 from public.categorias_exercicio c where c.id = categoria_id and c.org_id = exercicios.org_id))
  );
create policy exercicios_update on public.exercicios for update to authenticated
  using (public.is_membro(org_id))
  with check (
    public.is_membro(org_id)
    and (categoria_id is null or exists (select 1 from public.categorias_exercicio c where c.id = categoria_id and c.org_id = exercicios.org_id))
  );
grant insert (categoria_id, canal, duracao_seg) on public.exercicios to authenticated;
grant update (categoria_id, canal, duracao_seg) on public.exercicios to authenticated;

create policy exercicios_paciente_select on public.exercicios_paciente for select to authenticated using (public.is_membro(org_id));
create policy exercicios_paciente_insert on public.exercicios_paciente for insert to authenticated
  with check (
    public.is_membro(org_id)
    and exists (select 1 from public.pacientes p where p.id = paciente_id and p.org_id = exercicios_paciente.org_id)
    and exists (select 1 from public.exercicios e where e.id = exercicio_id and e.org_id = exercicios_paciente.org_id)
  );
create policy exercicios_paciente_delete on public.exercicios_paciente for delete to authenticated using (public.is_membro(org_id));
grant select on public.exercicios_paciente to authenticated;
grant insert (org_id, paciente_id, exercicio_id, observacao) on public.exercicios_paciente to authenticated;
grant delete on public.exercicios_paciente to authenticated;

create trigger categorias_exercicio_auditar after insert or update or delete on public.categorias_exercicio
for each row execute function public.auditar();
create trigger exercicios_paciente_auditar after insert or update or delete on public.exercicios_paciente
for each row execute function public.auditar();
