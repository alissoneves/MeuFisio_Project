-- Revisão final (I6): apagar o usuário zera `usado_por` (on delete set null),
-- mas `usado_em` continua preenchido. Um convite com `usado_em` nunca volta a valer.

create or replace function public.cadastro_permitido(p_convite text, p_email text) returns boolean
language plpgsql volatile security definer
set search_path = public
as $$
declare
  v_publico boolean;
begin
  select (valor = 'true'::jsonb) into v_publico
    from public.config_app where chave = 'cadastro_publico';
  if coalesce(v_publico, false) then
    return true;
  end if;

  perform 1 from public.convites c
    where c.codigo = p_convite
      and c.usado_por is null
      and c.usado_em is null
      and c.expira_em > now()
      and (c.email is null or lower(c.email) = lower(coalesce(p_email, '')))
    for update;
  return found;
end;
$$;
revoke all on function public.cadastro_permitido(text, text) from public, anon, authenticated;

create or replace function public.apos_criar_usuario() returns trigger
language plpgsql security definer
set search_path = public
as $$
declare
  v_publico boolean;
  v_marcados int;
begin
  update public.convites
     set usado_por = new.id, usado_em = now()
   where codigo = new.raw_user_meta_data ->> 'convite'
     and usado_por is null
     and usado_em is null;
  get diagnostics v_marcados = row_count;

  select (valor = 'true'::jsonb) into v_publico
    from public.config_app where chave = 'cadastro_publico';
  if v_marcados = 0 and not coalesce(v_publico, false) then
    raise exception 'Cadastro apenas por convite.' using errcode = 'P0001';
  end if;

  insert into public.perfis (id, nome_exibicao)
  values (new.id, new.raw_user_meta_data ->> 'nome');
  return new;
end;
$$;
revoke all on function public.apos_criar_usuario() from public;
