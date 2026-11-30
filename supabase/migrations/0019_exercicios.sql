-- Fase 6: exercícios da organização, programa do paciente e registros de execução (feitos pelo paciente via link).
create table public.exercicios (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizacoes (id) on delete cascade,
  nome text not null check (length(nome) between 1 and 80),
  regiao text not null check (length(regiao) between 1 and 40),
  objetivo text not null check (objetivo in ('mobilidade', 'forca', 'equilibrio', 'respiratorio', 'alongamento')),
  nivel text not null check (nivel in ('iniciante', 'intermediario', 'avancado')),
  instrucoes text check (length(instrucoes) <= 2000),
  cuidados text check (length(cuidados) <= 1000),
  youtube_id text check (youtube_id ~ '^[A-Za-z0-9_-]{11}$'),
  ativo boolean not null default true,
  criado_em timestamptz not null default now()
);
create index exercicios_org_idx on public.exercicios (org_id, nome);

create table public.programas (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizacoes (id) on delete cascade,
  paciente_id uuid not null references public.pacientes (id),
  nome text not null check (length(nome) between 1 and 80),
  observacoes text check (length(observacoes) <= 1000),
  inicio date not null,
  fim date,
  dias_semana smallint[] not null
    check (cardinality(dias_semana) between 1 and 7 and dias_semana <@ array[0, 1, 2, 3, 4, 5, 6]::smallint[]),
  ativo boolean not null default true,
  criado_em timestamptz not null default now(),
  check (fim is null or fim >= inicio)
);
create index programas_paciente_idx on public.programas (org_id, paciente_id, criado_em);

create table public.programa_itens (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizacoes (id) on delete cascade,
  programa_id uuid not null references public.programas (id),
  exercicio_id uuid not null references public.exercicios (id),
  ordem integer not null check (ordem >= 0),
  series integer check (series between 1 and 20),
  repeticoes integer check (repeticoes between 1 and 200),
  tempo_seg integer check (tempo_seg between 1 and 3600),
  carga text check (length(carga) <= 40),
  observacao text check (length(observacao) <= 300),
  check (series is not null or repeticoes is not null or tempo_seg is not null)
);
create index programa_itens_programa_idx on public.programa_itens (programa_id, ordem);

create table public.registros_execucao (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizacoes (id) on delete cascade,
  programa_id uuid not null references public.programas (id),
  data date not null,
  itens_feitos uuid[] not null default '{}',
  dor smallint check (dor between 0 and 10),
  comentario text check (length(comentario) <= 500),
  atualizado_em timestamptz not null default now(),
  unique (programa_id, data)
);

alter table public.exercicios enable row level security;
alter table public.programas enable row level security;
alter table public.programa_itens enable row level security;
alter table public.registros_execucao enable row level security;

revoke all on public.exercicios, public.programas, public.programa_itens, public.registros_execucao from anon, authenticated;

create policy exercicios_select on public.exercicios for select to authenticated using (public.is_membro(org_id));
create policy exercicios_insert on public.exercicios for insert to authenticated with check (public.is_membro(org_id));
create policy exercicios_update on public.exercicios for update to authenticated
  using (public.is_membro(org_id)) with check (public.is_membro(org_id));
grant select on public.exercicios to authenticated;
grant insert (org_id, nome, regiao, objetivo, nivel, instrucoes, cuidados, youtube_id) on public.exercicios to authenticated;
grant update (nome, regiao, objetivo, nivel, instrucoes, cuidados, youtube_id, ativo) on public.exercicios to authenticated;

create policy programas_select on public.programas for select to authenticated using (public.is_membro(org_id));
create policy programas_insert on public.programas for insert to authenticated
  with check (
    public.is_membro(org_id)
    and exists (select 1 from public.pacientes p where p.id = paciente_id and p.org_id = programas.org_id)
  );
create policy programas_update on public.programas for update to authenticated
  using (public.is_membro(org_id)) with check (public.is_membro(org_id));
grant select on public.programas to authenticated;
grant insert (org_id, paciente_id, nome, observacoes, inicio, fim, dias_semana) on public.programas to authenticated;
grant update (ativo) on public.programas to authenticated;

create policy programa_itens_select on public.programa_itens for select to authenticated using (public.is_membro(org_id));
create policy programa_itens_insert on public.programa_itens for insert to authenticated
  with check (
    public.is_membro(org_id)
    and exists (select 1 from public.programas g where g.id = programa_id and g.org_id = programa_itens.org_id)
    and exists (select 1 from public.exercicios e where e.id = exercicio_id and e.org_id = programa_itens.org_id)
  );
grant select on public.programa_itens to authenticated;
grant insert (org_id, programa_id, exercicio_id, ordem, series, repeticoes, tempo_seg, carga, observacao) on public.programa_itens to authenticated;

create policy registros_select on public.registros_execucao for select to authenticated using (public.is_membro(org_id));
grant select on public.registros_execucao to authenticated;

-- Programa e itens numa transação só, com os privilégios de quem chama (a RLS vale para cada insert).
create function public.criar_programa(
  p_org uuid, p_paciente uuid, p_nome text, p_observacoes text, p_inicio date, p_fim date, p_dias smallint[], p_itens jsonb
) returns uuid
language plpgsql security invoker set search_path = public as $$
declare
  v_id uuid;
begin
  insert into public.programas (org_id, paciente_id, nome, observacoes, inicio, fim, dias_semana)
  values (p_org, p_paciente, p_nome, p_observacoes, p_inicio, p_fim, p_dias)
  returning id into v_id;

  insert into public.programa_itens (org_id, programa_id, exercicio_id, ordem, series, repeticoes, tempo_seg, carga, observacao)
  select p_org, v_id, (i.item ->> 'exercicio_id')::uuid, (i.ordem - 1)::int,
         (i.item ->> 'series')::int, (i.item ->> 'repeticoes')::int, (i.item ->> 'tempo_seg')::int,
         i.item ->> 'carga', i.item ->> 'observacao'
    from jsonb_array_elements(p_itens) with ordinality as i(item, ordem);
  return v_id;
end;
$$;
revoke all on function public.criar_programa(uuid, uuid, text, text, date, date, smallint[], jsonb) from public, anon;
grant execute on function public.criar_programa(uuid, uuid, text, text, date, date, smallint[], jsonb) to authenticated;

-- O paciente registra o dia pelo link (servidor, service role): um registro por programa e dia; só itens do programa ativo.
create function public.registrar_execucao(
  p_programa uuid, p_org uuid, p_data date, p_itens uuid[], p_dor smallint, p_comentario text
) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.programas where id = p_programa and org_id = p_org and ativo) then
    raise exception 'programa inválido' using errcode = 'P0001';
  end if;
  if exists (
    select 1 from unnest(p_itens) as x(id)
     where not exists (select 1 from public.programa_itens i where i.id = x.id and i.programa_id = p_programa)
  ) then
    raise exception 'item inválido' using errcode = 'P0001';
  end if;
  insert into public.registros_execucao (org_id, programa_id, data, itens_feitos, dor, comentario)
  values (p_org, p_programa, p_data, p_itens, p_dor, p_comentario)
  on conflict (programa_id, data) do update
    set itens_feitos = excluded.itens_feitos, dor = excluded.dor, comentario = excluded.comentario, atualizado_em = now();
end;
$$;
revoke all on function public.registrar_execucao(uuid, uuid, date, uuid[], smallint, text) from public, anon, authenticated;
grant execute on function public.registrar_execucao(uuid, uuid, date, uuid[], smallint, text) to service_role;

-- Link público do programa (tipo p): o alvo é um programa da mesma organização.
alter table public.links_publicos drop constraint links_publicos_tipo_check;
alter table public.links_publicos add constraint links_publicos_tipo_check check (tipo in ('c', 'q', 'p'));
drop policy links_publicos_insert on public.links_publicos;
create policy links_publicos_insert on public.links_publicos for insert to authenticated
  with check (
    public.is_membro(org_id)
    and (
      (tipo = 'c' and exists (select 1 from public.atendimentos a where a.id = alvo_id and a.org_id = links_publicos.org_id))
      or (tipo = 'q' and exists (select 1 from public.questionarios_enviados q where q.id = alvo_id and q.org_id = links_publicos.org_id))
      or (tipo = 'p' and exists (select 1 from public.programas g where g.id = alvo_id and g.org_id = links_publicos.org_id))
    )
  );
