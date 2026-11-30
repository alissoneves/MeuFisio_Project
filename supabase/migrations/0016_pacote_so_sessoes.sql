-- Revisão da Fase 4: só sessão e retorno consomem pacote. Avaliação e aula (turma) com valor geram a receber.
create or replace function public.ao_realizar_atendimento() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_pacote uuid;
  v_categoria uuid;
begin
  if not (new.status = 'realizado' and old.status is distinct from 'realizado') then return new; end if;
  if new.pacote_id is not null then return new; end if; -- já baixou um pacote: realizar de novo não baixa outra sessão

  if new.tipo in ('sessao', 'retorno') then
    select id into v_pacote from public.pacotes
     where org_id = new.org_id and paciente_id = new.paciente_id and ativo and sessoes_usadas < sessoes_total
     order by criado_em, id limit 1 for update;
  end if;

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
