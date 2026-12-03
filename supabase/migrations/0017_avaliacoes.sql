-- Fase 5: avaliações por escala e questionários que o paciente responde pelo link.
-- O escore é calculado no servidor; o cliente autenticado só lê `avaliacoes`.
create table public.avaliacoes (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizacoes (id) on delete cascade,
  paciente_id uuid not null references public.pacientes (id),
  escala_id text not null check (length(escala_id) between 1 and 80),
  respostas jsonb not null,
  total integer not null check (total >= 0),
  maximo integer not null check (maximo >= 0),
  faixa text,
  origem text not null check (origem in ('profissional', 'paciente')),
  criado_em timestamptz not null default now()
);
create index avaliacoes_paciente_idx on public.avaliacoes (org_id, paciente_id, criado_em);

create table public.questionarios_enviados (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizacoes (id) on delete cascade,
  paciente_id uuid not null references public.pacientes (id),
  escala_id text not null check (length(escala_id) between 1 and 80),
  expira_em timestamptz not null,
  respondido_em timestamptz,
  avaliacao_id uuid references public.avaliacoes (id),
  criado_em timestamptz not null default now()
);
create index questionarios_paciente_idx on public.questionarios_enviados (org_id, paciente_id, criado_em);

alter table public.avaliacoes enable row level security;
alter table public.questionarios_enviados enable row level security;

create policy avaliacoes_select on public.avaliacoes for select to authenticated using (public.is_membro(org_id));
revoke all on public.avaliacoes from anon, authenticated;
grant select on public.avaliacoes to authenticated;

create policy questionarios_select on public.questionarios_enviados for select to authenticated using (public.is_membro(org_id));
create policy questionarios_insert on public.questionarios_enviados for insert to authenticated
  with check (
    public.is_membro(org_id)
    and respondido_em is null and avaliacao_id is null
    and exists (select 1 from public.pacientes p where p.id = paciente_id and p.org_id = questionarios_enviados.org_id)
  );
revoke all on public.questionarios_enviados from anon, authenticated;
grant select on public.questionarios_enviados to authenticated;
grant insert (org_id, paciente_id, escala_id, expira_em) on public.questionarios_enviados to authenticated;

-- Link público também para questionário (tipo q): o alvo é um questionário da mesma organização.
alter table public.links_publicos drop constraint links_publicos_tipo_check;
alter table public.links_publicos add constraint links_publicos_tipo_check check (tipo in ('c', 'q'));
drop policy links_publicos_insert on public.links_publicos;
create policy links_publicos_insert on public.links_publicos for insert to authenticated
  with check (
    public.is_membro(org_id)
    and (
      (tipo = 'c' and exists (select 1 from public.atendimentos a where a.id = alvo_id and a.org_id = links_publicos.org_id))
      or (tipo = 'q' and exists (select 1 from public.questionarios_enviados q where q.id = alvo_id and q.org_id = links_publicos.org_id))
    )
  );
