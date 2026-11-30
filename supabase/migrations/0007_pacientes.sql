-- Pacientes (ou alunos, no Pilates) de cada organização.

create table public.pacientes (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizacoes (id) on delete restrict,
  nome text not null check (char_length(nome) between 2 and 160),
  nascimento date,
  cpf text check (cpf ~ '^\d{11}$'),
  telefone text check (telefone ~ '^55\d{10,11}$'),
  email text,
  cep text,
  logradouro text,
  numero text,
  complemento text,
  bairro text,
  cidade text,
  uf text check (uf ~ '^[A-Z]{2}$'),
  referencia text,
  lat numeric(9, 6),
  lng numeric(9, 6),
  contato_emergencia_nome text,
  contato_emergencia_telefone text,
  convenio text,
  queixa_principal text,
  diagnostico_clinico text,
  observacoes text,
  consentimento_em timestamptz not null,
  ativo boolean not null default true,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create index pacientes_org_nome_idx on public.pacientes (org_id, lower(nome));

create trigger pacientes_tocar before update on public.pacientes
for each row execute function public.tocar_atualizado_em();
create trigger pacientes_auditar after insert or update or delete on public.pacientes
for each row execute function public.auditar();

alter table public.pacientes enable row level security;
create policy pacientes_select on public.pacientes for select to authenticated
  using (public.is_membro(org_id));
create policy pacientes_insert on public.pacientes for insert to authenticated
  with check (public.is_membro(org_id));
create policy pacientes_update on public.pacientes for update to authenticated
  using (public.is_membro(org_id)) with check (public.is_membro(org_id));
-- Pacientes não são apagados: arquivam-se com ativo = false.
revoke delete on public.pacientes from authenticated;
