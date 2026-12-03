-- Correções da revisão final da Fase 1.

-- 1) Onboarding atômico: duas chamadas simultâneas do mesmo usuário (duas abas, retry de rede)
--    passavam juntas pela checagem "já tem consultório" e criavam duas organizações.
--    A trava consultiva serializa as chamadas do mesmo usuário; a segunda enxerga a organização da primeira.
create or replace function public.criar_organizacao(
  p_nome text, p_segmento text, p_crefito text, p_telefone text, p_cidade text
) returns uuid
language plpgsql security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_id uuid;
begin
  if v_user is null then
    raise exception 'Não autenticado.' using errcode = 'P0001';
  end if;
  if char_length(trim(coalesce(p_nome, ''))) not between 2 and 120 then
    raise exception 'Informe o nome do consultório.' using errcode = 'P0001';
  end if;
  if p_segmento is null or p_segmento not in ('domiciliar', 'clinica', 'pilates') then
    raise exception 'Segmento inválido.' using errcode = 'P0001';
  end if;

  perform pg_advisory_xact_lock(hashtext('criar_organizacao:' || v_user::text));

  if exists (select 1 from public.membros where user_id = v_user) then
    raise exception 'Você já tem um consultório.' using errcode = 'P0001';
  end if;

  insert into public.organizacoes (nome, segmento, crefito, telefone, cidade)
  values (trim(p_nome), p_segmento, nullif(trim(p_crefito), ''), nullif(trim(p_telefone), ''), nullif(trim(p_cidade), ''))
  returning id into v_id;

  insert into public.membros (org_id, user_id, papel) values (v_id, v_user, 'dono');
  return v_id;
end;
$$;

-- 2) O consentimento LGPD, a organização e a data de criação do paciente não podem ser reescritos:
--    só as colunas editáveis (e o arquivamento) recebem UPDATE.
revoke update on public.pacientes from authenticated;
grant update (
  nome, nascimento, cpf, telefone, email, cep, logradouro, numero, complemento, bairro, cidade, uf,
  referencia, lat, lng, contato_emergencia_nome, contato_emergencia_telefone, convenio,
  queixa_principal, diagnostico_clinico, observacoes, ativo
) on public.pacientes to authenticated;
