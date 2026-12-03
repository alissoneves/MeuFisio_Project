-- MeuFisio 2.0, Fase 2: agenda, mensagens do WhatsApp e links públicos.

create table public.atendimentos (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizacoes (id) on delete restrict,
  paciente_id uuid not null references public.pacientes (id) on delete restrict,
  profissional_id uuid references auth.users (id) on delete set null default auth.uid(),
  inicio timestamptz not null,
  duracao_min int not null default 50 check (duracao_min between 5 and 480),
  tipo text not null default 'sessao' check (tipo in ('avaliacao', 'sessao', 'retorno', 'aula')),
  local text not null default 'consultorio' check (local in ('consultorio', 'domicilio', 'online')),
  endereco text,
  status text not null default 'agendado'
    check (status in ('agendado', 'confirmado', 'realizado', 'faltou', 'cancelado')),
  valor numeric(10, 2) check (valor >= 0),
  recorrencia_id uuid,
  observacoes text check (char_length(observacoes) <= 1000),
  remarcacao_pedida_em timestamptz,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create index atendimentos_org_inicio_idx on public.atendimentos (org_id, inicio);
create index atendimentos_paciente_idx on public.atendimentos (paciente_id, inicio desc);

create trigger atendimentos_tocar before update on public.atendimentos
for each row execute function public.tocar_atualizado_em();
create trigger atendimentos_auditar after insert or update or delete on public.atendimentos
for each row execute function public.auditar();

-- Modelos de mensagem da organização (o padrão fica no código).
create table public.modelos_mensagem (
  org_id uuid not null references public.organizacoes (id) on delete cascade,
  tipo text not null check (tipo in
    ('confirmacao', 'lembrete', 'remarcacao', 'cobranca', 'exercicios', 'questionario', 'relatorio', 'a_caminho')),
  texto text not null check (char_length(texto) between 1 and 1000),
  atualizado_em timestamptz not null default now(),
  primary key (org_id, tipo)
);
create trigger modelos_mensagem_tocar before update on public.modelos_mensagem
for each row execute function public.tocar_atualizado_em();

-- Cada toque em "enviar no WhatsApp" fica registrado.
create table public.mensagens_enviadas (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizacoes (id) on delete cascade,
  paciente_id uuid not null references public.pacientes (id) on delete cascade,
  atendimento_id uuid references public.atendimentos (id) on delete set null,
  tipo text not null check (tipo in
    ('confirmacao', 'lembrete', 'remarcacao', 'cobranca', 'exercicios', 'questionario', 'relatorio', 'a_caminho')),
  user_id uuid default auth.uid() references auth.users (id) on delete set null,
  enviada_em timestamptz not null default now()
);
create index mensagens_enviadas_atendimento_idx on public.mensagens_enviadas (atendimento_id, enviada_em desc);

-- Links públicos (confirmação): o banco guarda só o hash do token.
create table public.links_publicos (
  token_hash text primary key,
  org_id uuid not null references public.organizacoes (id) on delete cascade,
  tipo text not null check (tipo in ('c')),
  alvo_id uuid not null,
  expira_em timestamptz not null,
  criado_em timestamptz not null default now()
);
create index links_publicos_alvo_idx on public.links_publicos (alvo_id);

alter table public.atendimentos enable row level security;
alter table public.modelos_mensagem enable row level security;
alter table public.mensagens_enviadas enable row level security;
alter table public.links_publicos enable row level security;

-- atendimentos: o paciente precisa ser da mesma organização.
create policy atendimentos_select on public.atendimentos for select to authenticated
  using (public.is_membro(org_id));
create policy atendimentos_insert on public.atendimentos for insert to authenticated
  with check (
    public.is_membro(org_id)
    and exists (select 1 from public.pacientes p where p.id = paciente_id and p.org_id = atendimentos.org_id)
  );
create policy atendimentos_update on public.atendimentos for update to authenticated
  using (public.is_membro(org_id))
  with check (
    public.is_membro(org_id)
    and exists (select 1 from public.pacientes p where p.id = paciente_id and p.org_id = atendimentos.org_id)
  );
revoke delete on public.atendimentos from authenticated;
revoke update on public.atendimentos from authenticated;
grant update (inicio, duracao_min, tipo, local, endereco, status, valor, observacoes, remarcacao_pedida_em, profissional_id)
  on public.atendimentos to authenticated;

create policy modelos_mensagem_select on public.modelos_mensagem for select to authenticated
  using (public.is_membro(org_id));
create policy modelos_mensagem_insert on public.modelos_mensagem for insert to authenticated
  with check (public.is_membro(org_id));
create policy modelos_mensagem_update on public.modelos_mensagem for update to authenticated
  using (public.is_membro(org_id)) with check (public.is_membro(org_id));
create policy modelos_mensagem_delete on public.modelos_mensagem for delete to authenticated
  using (public.is_membro(org_id));

create policy mensagens_enviadas_select on public.mensagens_enviadas for select to authenticated
  using (public.is_membro(org_id));
create policy mensagens_enviadas_insert on public.mensagens_enviadas for insert to authenticated
  with check (public.is_membro(org_id));
revoke update, delete on public.mensagens_enviadas from authenticated;

create policy links_publicos_select on public.links_publicos for select to authenticated
  using (public.is_membro(org_id));
create policy links_publicos_insert on public.links_publicos for insert to authenticated
  with check (
    public.is_membro(org_id)
    and exists (select 1 from public.atendimentos a where a.id = alvo_id and a.org_id = links_publicos.org_id)
  );
revoke update, delete on public.links_publicos from authenticated;

-- Anônimo não acessa nada (a página pública lê pelo servidor, com a service role).
revoke all on public.atendimentos, public.modelos_mensagem, public.mensagens_enviadas, public.links_publicos from anon;
