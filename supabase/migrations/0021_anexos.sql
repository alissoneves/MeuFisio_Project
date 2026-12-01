-- Fase 3b: anexos do prontuário (fotos, exames, PDFs) e novos tipos de uso da IA.
create table public.anexos (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizacoes (id) on delete cascade,
  paciente_id uuid not null references public.pacientes (id),
  nome text not null check (length(nome) between 1 and 120),
  tipo text not null check (tipo in ('image/jpeg', 'image/png', 'image/webp', 'application/pdf')),
  tamanho integer not null check (tamanho between 1 and 10485760),
  caminho text not null unique check (length(caminho) between 1 and 400),
  criado_por uuid references auth.users (id),
  criado_em timestamptz not null default now()
);
create index anexos_paciente_idx on public.anexos (org_id, paciente_id, criado_em);

alter table public.anexos enable row level security;
create policy anexos_select on public.anexos for select to authenticated using (public.is_membro(org_id));
-- Só o servidor grava (depois de subir o arquivo e conferir organização e paciente); o anexo não se altera nem se apaga.
revoke all on public.anexos from anon, authenticated;
grant select on public.anexos to authenticated;

create trigger anexos_auditar after insert or update or delete on public.anexos
for each row execute function public.auditar();

-- Resumo do histórico e sugestão de plano contam na mesma cota mensal de IA.
alter table public.uso_ia drop constraint uso_ia_tipo_check;
alter table public.uso_ia add constraint uso_ia_tipo_check check (tipo in ('evolucao', 'resumo', 'plano'));

-- Bucket privado: sem política para anon nem authenticated, só o servidor (service role) lê e grava.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('prontuario', 'prontuario', false, 10485760, array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
on conflict (id) do update
  set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
