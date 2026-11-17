-- Cadastro apenas por convite (ruling R6): trigger before insert em auth.users,
-- sem depender de configuração de hook no painel do Supabase.

create function public.cadastro_permitido(p_convite text, p_email text) returns boolean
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

  -- Trava a linha do convite: cadastros simultâneos com o mesmo código
  -- se serializam e o segundo enxerga usado_por preenchido.
  perform 1 from public.convites c
    where c.codigo = p_convite
      and c.usado_por is null
      and c.expira_em > now()
      and (c.email is null or lower(c.email) = lower(coalesce(p_email, '')))
    for update;
  return found;
end;
$$;
revoke all on function public.cadastro_permitido(text, text) from public, anon, authenticated;

create function public.antes_de_criar_usuario() returns trigger
language plpgsql security definer
set search_path = public
as $$
begin
  if not public.cadastro_permitido(new.raw_user_meta_data ->> 'convite', new.email) then
    raise exception 'Cadastro apenas por convite.' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

create trigger auth_antes_de_criar_usuario
before insert on auth.users
for each row execute function public.antes_de_criar_usuario();

-- Após criar o usuário: marca o convite como usado e cria o perfil.
create function public.apos_criar_usuario() returns trigger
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
     and usado_por is null;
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

create trigger auth_apos_criar_usuario
after insert on auth.users
for each row execute function public.apos_criar_usuario();

revoke all on function public.antes_de_criar_usuario() from public;
revoke all on function public.apos_criar_usuario() from public;
