-- Gerar as aulas do mês de novo não pode falhar nem duplicar, mesmo com a turma cheia.
-- 1) O upsert do PostgREST só infere índice único completo (sem predicado). Linhas sem turma têm
--    turma_id nulo e nunca colidem entre si, então o índice completo vale para todos.
drop index public.atendimentos_turma_aluno_uk;
create unique index atendimentos_turma_aluno_uk on public.atendimentos (turma_id, paciente_id, inicio);

-- 2) O trigger roda antes do ON CONFLICT: uma aula que já existe não conta como vaga nova.
create or replace function public.checar_capacidade_aula() returns trigger
language plpgsql as $$
declare
  v_cap int;
  v_ocupadas int;
begin
  if new.turma_id is null or new.status = 'cancelado' then return new; end if;
  if tg_op = 'UPDATE' and not (old.status = 'cancelado' or new.inicio is distinct from old.inicio) then
    return new;
  end if;
  if tg_op = 'INSERT' and exists (
    select 1 from public.atendimentos
    where turma_id = new.turma_id and paciente_id = new.paciente_id and inicio = new.inicio
  ) then
    return new; -- duplicata: o índice único decide (ON CONFLICT ignora ou o insert falha com 23505)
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
