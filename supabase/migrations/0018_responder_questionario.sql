-- Revisão da Fase 5: reservar o questionário, gravar a avaliação e vinculá-la acontecem numa só transação.
-- Se qualquer passo falha, a reserva desfaz junto e o paciente pode tentar de novo com o mesmo link.
create function public.responder_questionario(
  p_questionario uuid,
  p_org uuid,
  p_respostas jsonb,
  p_total integer,
  p_maximo integer,
  p_faixa text
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_paciente uuid;
  v_escala text;
  v_avaliacao uuid;
begin
  update public.questionarios_enviados
     set respondido_em = now()
   where id = p_questionario and org_id = p_org and respondido_em is null and expira_em > now()
  returning paciente_id, escala_id into v_paciente, v_escala;
  if not found then return null; end if;

  insert into public.avaliacoes (org_id, paciente_id, escala_id, respostas, total, maximo, faixa, origem)
  values (p_org, v_paciente, v_escala, p_respostas, p_total, p_maximo, p_faixa, 'paciente')
  returning id into v_avaliacao;

  update public.questionarios_enviados set avaliacao_id = v_avaliacao where id = p_questionario;
  return v_avaliacao;
end;
$$;
revoke all on function public.responder_questionario(uuid, uuid, jsonb, integer, integer, text) from public, anon, authenticated;
grant execute on function public.responder_questionario(uuid, uuid, jsonb, integer, integer, text) to service_role;
