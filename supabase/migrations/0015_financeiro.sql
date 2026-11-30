-- MeuFisio 2.0, Fase 4: financeiro (categorias, lançamentos, pacotes) e o gatilho do "realizado".

create table public.categorias (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizacoes (id) on delete cascade,
  nome text not null check (char_length(nome) between 1 and 60),
  tipo text not null default 'ambas' check (tipo in ('receita', 'despesa', 'ambas')),
  ativa boolean not null default true,
  criado_em timestamptz not null default now(),
  unique (org_id, nome)
);

create table public.pacotes (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizacoes (id) on delete restrict,
  paciente_id uuid not null references public.pacientes (id) on delete restrict,
  nome text not null check (char_length(nome) between 1 and 80),
  sessoes_total int not null check (sessoes_total between 1 and 200),
  sessoes_usadas int not null default 0 check (sessoes_usadas >= 0),
  valor numeric(12, 2) not null default 0 check (valor >= 0),
  ativo boolean not null default true,
  criado_em timestamptz not null default now(),
  check (sessoes_usadas <= sessoes_total)
);
create index pacotes_paciente_idx on public.pacotes (paciente_id, criado_em);

create table public.lancamentos (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizacoes (id) on delete restrict,
  tipo text not null check (tipo in ('receita', 'despesa')),
  categoria_id uuid references public.categorias (id) on delete restrict,
  descricao text not null check (char_length(descricao) between 1 and 120),
  valor numeric(12, 2) not null check (valor > 0),
  vencimento date not null,
  pago_em date,
  forma text check (forma in ('pix', 'dinheiro', 'cartao_debito', 'cartao_credito', 'transferencia', 'convenio')),
  paciente_id uuid references public.pacientes (id) on delete restrict,
  atendimento_id uuid unique references public.atendimentos (id) on delete restrict,
  pacote_id uuid references public.pacotes (id) on delete restrict,
  cancelado_em timestamptz,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create index lancamentos_org_venc_idx on public.lancamentos (org_id, vencimento);
create index lancamentos_org_pago_idx on public.lancamentos (org_id, pago_em);
create index lancamentos_paciente_idx on public.lancamentos (paciente_id);

alter table public.atendimentos add column pacote_id uuid references public.pacotes (id) on delete restrict;

create trigger lancamentos_tocar before update on public.lancamentos
for each row execute function public.tocar_atualizado_em();
create trigger lancamentos_auditar after insert or update or delete on public.lancamentos
for each row execute function public.auditar();
create trigger pacotes_auditar after insert or update or delete on public.pacotes
for each row execute function public.auditar();

-- Categorias padrão: toda organização nasce com elas; as existentes recebem agora.
create function public.criar_categorias_padrao(p_org uuid) returns void
language sql security definer set search_path = public as $$
  insert into public.categorias (org_id, nome, tipo) values
    (p_org, 'Atendimentos', 'receita'),
    (p_org, 'Pacotes', 'receita'),
    (p_org, 'Deslocamento/combustível', 'despesa'),
    (p_org, 'Material', 'despesa'),
    (p_org, 'Aluguel', 'despesa'),
    (p_org, 'Impostos', 'despesa'),
    (p_org, 'Cursos', 'despesa'),
    (p_org, 'Outros', 'ambas')
  on conflict (org_id, nome) do nothing;
$$;
revoke all on function public.criar_categorias_padrao(uuid) from public, anon, authenticated;

create function public.trg_categorias_padrao() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform public.criar_categorias_padrao(new.id);
  return new;
end;
$$;
create trigger organizacoes_categorias after insert on public.organizacoes
for each row execute function public.trg_categorias_padrao();
select public.criar_categorias_padrao(id) from public.organizacoes;

alter table public.categorias enable row level security;
alter table public.pacotes enable row level security;
alter table public.lancamentos enable row level security;

create policy categorias_select on public.categorias for select to authenticated using (public.is_membro(org_id));
revoke insert, update, delete on public.categorias from authenticated;

create policy pacotes_select on public.pacotes for select to authenticated using (public.is_membro(org_id));
create policy pacotes_insert on public.pacotes for insert to authenticated
  with check (
    public.is_membro(org_id)
    and exists (select 1 from public.pacientes p where p.id = paciente_id and p.org_id = pacotes.org_id)
  );
create policy pacotes_update on public.pacotes for update to authenticated
  using (public.is_membro(org_id)) with check (public.is_membro(org_id));
revoke delete on public.pacotes from authenticated;
revoke update on public.pacotes from authenticated;
grant update (nome, ativo) on public.pacotes to authenticated;

create policy lancamentos_select on public.lancamentos for select to authenticated using (public.is_membro(org_id));
create policy lancamentos_insert on public.lancamentos for insert to authenticated
  with check (
    public.is_membro(org_id)
    and (categoria_id is null or exists (select 1 from public.categorias c where c.id = categoria_id and c.org_id = lancamentos.org_id))
    and (paciente_id is null or exists (select 1 from public.pacientes p where p.id = paciente_id and p.org_id = lancamentos.org_id))
    and (atendimento_id is null or exists (select 1 from public.atendimentos a where a.id = atendimento_id and a.org_id = lancamentos.org_id))
    and (pacote_id is null or exists (select 1 from public.pacotes k where k.id = pacote_id and k.org_id = lancamentos.org_id))
  );
create policy lancamentos_update on public.lancamentos for update to authenticated
  using (public.is_membro(org_id))
  with check (
    public.is_membro(org_id)
    and (categoria_id is null or exists (select 1 from public.categorias c where c.id = categoria_id and c.org_id = lancamentos.org_id))
  );
revoke delete on public.lancamentos from authenticated;
revoke update on public.lancamentos from authenticated;
grant update (categoria_id, descricao, valor, vencimento, pago_em, forma, cancelado_em) on public.lancamentos to authenticated;

revoke all on public.categorias, public.pacotes, public.lancamentos from anon;

-- Ao marcar a sessão como realizada: baixa 1 do pacote mais antigo com saldo; sem pacote, com valor, lança a receber.
-- Roda com os privilégios do dono (a tabela de pacotes não aceita update do cliente), sempre dentro da organização da sessão.
create function public.ao_realizar_atendimento() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_pacote uuid;
  v_categoria uuid;
begin
  if not (new.status = 'realizado' and old.status is distinct from 'realizado') then return new; end if;
  if new.pacote_id is not null then return new; end if; -- já baixou um pacote: realizar de novo não baixa outra sessão

  select id into v_pacote from public.pacotes
   where org_id = new.org_id and paciente_id = new.paciente_id and ativo and sessoes_usadas < sessoes_total
   order by criado_em, id limit 1 for update;

  if v_pacote is not null then
    update public.pacotes set sessoes_usadas = sessoes_usadas + 1 where id = v_pacote;
    new.pacote_id := v_pacote;
  elsif new.valor is not null and new.valor > 0 then
    select id into v_categoria from public.categorias where org_id = new.org_id and nome = 'Atendimentos';
    insert into public.lancamentos (org_id, tipo, categoria_id, descricao, valor, vencimento, paciente_id, atendimento_id)
    values (new.org_id, 'receita', v_categoria, 'Atendimento', new.valor,
            (now() at time zone 'America/Sao_Paulo')::date, new.paciente_id, new.id)
    on conflict (atendimento_id) do nothing;
  end if;
  return new;
end;
$$;
revoke all on function public.ao_realizar_atendimento() from public, anon, authenticated;
create trigger atendimentos_realizado before update of status on public.atendimentos
for each row execute function public.ao_realizar_atendimento();
