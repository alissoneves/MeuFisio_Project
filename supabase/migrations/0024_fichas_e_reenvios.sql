-- Fase 5b: fichas customizadas (modelos do profissional e fichas preenchidas por paciente)
-- e lembretes de reenvio do questionário.

create table public.modelos_ficha (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizacoes (id) on delete cascade,
  nome text not null check (length(nome) between 1 and 60),
  campos jsonb not null check (jsonb_typeof(campos) = 'array' and jsonb_array_length(campos) between 1 and 20),
  ativo boolean not null default true,
  criado_em timestamptz not null default now()
);
create index modelos_ficha_org_idx on public.modelos_ficha (org_id, nome);

-- A ficha preenchida guarda uma cópia dos campos: mudar o modelo depois não reescreve o histórico.
create table public.fichas_preenchidas (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizacoes (id) on delete cascade,
  paciente_id uuid not null references public.pacientes (id),
  modelo_id uuid not null references public.modelos_ficha (id),
  nome_modelo text not null check (length(nome_modelo) between 1 and 60),
  campos jsonb not null check (jsonb_typeof(campos) = 'array' and jsonb_array_length(campos) between 1 and 20),
  criado_por uuid references auth.users (id) default auth.uid(),
  criado_em timestamptz not null default now()
);
create index fichas_preenchidas_paciente_idx on public.fichas_preenchidas (org_id, paciente_id, criado_em);

create table public.reenvios_programados (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizacoes (id) on delete cascade,
  paciente_id uuid not null references public.pacientes (id),
  escala_id text not null check (length(escala_id) between 1 and 80),
  intervalo_dias smallint not null check (intervalo_dias in (7, 14, 30)),
  proximo_em date not null,
  criado_em timestamptz not null default now(),
  unique (paciente_id, escala_id)
);
create index reenvios_org_idx on public.reenvios_programados (org_id, proximo_em);

alter table public.modelos_ficha enable row level security;
alter table public.fichas_preenchidas enable row level security;
alter table public.reenvios_programados enable row level security;
revoke all on public.modelos_ficha, public.fichas_preenchidas, public.reenvios_programados from anon, authenticated;

create policy modelos_ficha_select on public.modelos_ficha for select to authenticated using (public.is_membro(org_id));
create policy modelos_ficha_insert on public.modelos_ficha for insert to authenticated with check (public.is_membro(org_id));
create policy modelos_ficha_update on public.modelos_ficha for update to authenticated
  using (public.is_membro(org_id)) with check (public.is_membro(org_id));
grant select on public.modelos_ficha to authenticated;
grant insert (org_id, nome, campos) on public.modelos_ficha to authenticated;
grant update (nome, campos, ativo) on public.modelos_ficha to authenticated;

-- Só insert e select: a ficha preenchida não se altera nem se apaga.
create policy fichas_preenchidas_select on public.fichas_preenchidas for select to authenticated using (public.is_membro(org_id));
create policy fichas_preenchidas_insert on public.fichas_preenchidas for insert to authenticated
  with check (
    public.is_membro(org_id)
    and exists (select 1 from public.pacientes p where p.id = paciente_id and p.org_id = fichas_preenchidas.org_id)
    and exists (select 1 from public.modelos_ficha m where m.id = modelo_id and m.org_id = fichas_preenchidas.org_id)
  );
grant select on public.fichas_preenchidas to authenticated;
grant insert (org_id, paciente_id, modelo_id, nome_modelo, campos) on public.fichas_preenchidas to authenticated;

create policy reenvios_select on public.reenvios_programados for select to authenticated using (public.is_membro(org_id));
create policy reenvios_insert on public.reenvios_programados for insert to authenticated
  with check (
    public.is_membro(org_id)
    and exists (select 1 from public.pacientes p where p.id = paciente_id and p.org_id = reenvios_programados.org_id)
  );
create policy reenvios_update on public.reenvios_programados for update to authenticated
  using (public.is_membro(org_id)) with check (public.is_membro(org_id));
create policy reenvios_delete on public.reenvios_programados for delete to authenticated using (public.is_membro(org_id));
grant select on public.reenvios_programados to authenticated;
grant insert (org_id, paciente_id, escala_id, intervalo_dias, proximo_em) on public.reenvios_programados to authenticated;
grant update (intervalo_dias, proximo_em) on public.reenvios_programados to authenticated;
grant delete on public.reenvios_programados to authenticated;

create trigger modelos_ficha_auditar after insert or update or delete on public.modelos_ficha
for each row execute function public.auditar();
create trigger fichas_preenchidas_auditar after insert or update or delete on public.fichas_preenchidas
for each row execute function public.auditar();
create trigger reenvios_programados_auditar after insert or update or delete on public.reenvios_programados
for each row execute function public.auditar();
