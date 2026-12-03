-- Cota mensal de IA sem corrida: a reserva conta e grava numa transação só, sob trava por organização.
-- Antes, a rota contava, chamava o Claude e só depois gravava: pedidos paralelos passavam todos pela contagem.
create function public.reservar_uso_ia(p_org uuid, p_tipo text, p_limite int, p_desde timestamptz)
returns uuid
language plpgsql security invoker set search_path = public as $$
declare
  v_usados int;
  v_id uuid;
begin
  perform pg_advisory_xact_lock(hashtextextended('uso_ia:' || p_org::text, 0));
  select count(*) into v_usados from public.uso_ia where org_id = p_org and criado_em >= p_desde;
  if v_usados >= p_limite then
    return null;
  end if;
  insert into public.uso_ia (org_id, tipo) values (p_org, p_tipo) returning id into v_id;
  return v_id;
end;
$$;
revoke all on function public.reservar_uso_ia(uuid, text, int, timestamptz) from public, anon;
grant execute on function public.reservar_uso_ia(uuid, text, int, timestamptz) to authenticated;

-- Preenche os tokens da reserva depois da resposta (a tabela não permite update direto); só uma vez.
create function public.anotar_tokens_ia(p_id uuid, p_entrada int, p_saida int)
returns void
language plpgsql security definer set search_path = public as $$
begin
  update public.uso_ia
     set tokens_entrada = greatest(p_entrada, 0), tokens_saida = greatest(p_saida, 0)
   where id = p_id and tokens_entrada = 0 and tokens_saida = 0 and public.is_membro(org_id);
end;
$$;
revoke all on function public.anotar_tokens_ia(uuid, int, int) from public, anon;
grant execute on function public.anotar_tokens_ia(uuid, int, int) to authenticated;
