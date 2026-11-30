begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

create function pg_temp.novo_usuario(p_id uuid, p_email text, p_meta jsonb default '{}') returns void
language sql as $f$
  insert into auth.users (id, aud, role, email, raw_user_meta_data)
  values (p_id, 'authenticated', 'authenticated', p_email, p_meta);
$f$;

create function pg_temp.tentar_alterar_paciente() returns int
language sql as $f$
  with u as (update public.pacientes set nome = 'invadido' where org_id = current_setting('t.org1')::uuid returning 1)
  select count(*)::int from u;
$f$;

select plan(18);

update public.config_app set valor = 'true'::jsonb where chave = 'cadastro_publico';
select pg_temp.novo_usuario('00000000-0000-0000-0000-0000000000f1', 'f1@teste.local');
select pg_temp.novo_usuario('00000000-0000-0000-0000-0000000000f2', 'f2@teste.local');

-- Usuário 1 cria o consultório e um paciente.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000f1","role":"authenticated"}', true);

select set_config('t.org1', public.criar_organizacao('Fisio Um', 'domiciliar', 'CREFITO-3 1', '11999990000', 'São Paulo')::text, true);

select isnt(current_setting('t.org1', true), '', 'criar_organizacao devolve o id da organização');

select is(
  (select papel from public.membros where org_id = current_setting('t.org1')::uuid and user_id = '00000000-0000-0000-0000-0000000000f1'),
  'dono', 'quem cria a organização vira dono');

select throws_ok(
  $$select public.criar_organizacao('Outra', 'clinica', null, null, null)$$,
  'P0001', 'Você já tem um consultório.', 'não cria uma segunda organização');

select lives_ok(
  $$insert into public.pacientes (org_id, nome, consentimento_em)
    values (current_setting('t.org1')::uuid, 'Lourdes Pereira', now())$$,
  'membro cadastra paciente na própria organização');

select is(
  (select count(*)::int from public.auditoria where tabela = 'pacientes' and acao = 'INSERT'
     and user_id = '00000000-0000-0000-0000-0000000000f1'),
  1, 'o cadastro do paciente fica na auditoria com o autor');

select throws_ok(
  $$insert into public.pacientes (org_id, nome) values (current_setting('t.org1')::uuid, 'Sem consentimento')$$,
  '23502', null, 'paciente sem consentimento é recusado');

select throws_ok(
  $$update public.pacientes set consentimento_em = now() where org_id = current_setting('t.org1')::uuid$$,
  '42501', null, 'o consentimento LGPD não pode ser reescrito');

select throws_ok(
  $$update public.pacientes set org_id = current_setting('t.org1')::uuid where org_id = current_setting('t.org1')::uuid$$,
  '42501', null, 'paciente não muda de organização');

select lives_ok(
  $$update public.pacientes set nome = 'Lourdes P. Pereira', ativo = false where org_id = current_setting('t.org1')::uuid$$,
  'dados editáveis e o arquivamento continuam permitidos');

select throws_ok(
  $$insert into public.membros (org_id, user_id, papel)
    values (current_setting('t.org1')::uuid, '00000000-0000-0000-0000-0000000000f2', 'dono')$$,
  '42501', null, 'ninguém se adiciona a uma organização por insert direto');

-- Usuário 2: validações da RPC e isolamento.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000f2","role":"authenticated"}', true);

select throws_ok(
  $$select public.criar_organizacao('Academia X', 'academia', null, null, null)$$,
  'P0001', 'Segmento inválido.', 'segmento fora da lista é recusado');

select throws_ok(
  $$select public.criar_organizacao(' ', 'clinica', null, null, null)$$,
  'P0001', 'Informe o nome do consultório.', 'nome vazio é recusado');

select set_config('t.org2', public.criar_organizacao('Fisio Dois', 'pilates', null, null, null)::text, true);

select is((select count(*)::int from public.organizacoes), 1, 'usuário 2 só enxerga a própria organização');

select is((select count(*)::int from public.pacientes), 0, 'usuário 2 não enxerga pacientes do usuário 1');

select is(
  pg_temp.tentar_alterar_paciente(),
  0, 'usuário 2 não altera paciente de outra organização');

select throws_ok(
  $$insert into public.pacientes (org_id, nome, consentimento_em)
    values (current_setting('t.org1')::uuid, 'Invasor', now())$$,
  '42501', null, 'usuário 2 não cadastra paciente na organização do usuário 1');

select is((select count(*)::int from public.auditoria), 0, 'usuário 2 não enxerga a auditoria de outra organização');

-- Telefone fora do padrão é recusado pelo banco.
select throws_ok(
  $$insert into public.pacientes (org_id, nome, telefone, consentimento_em)
    values (current_setting('t.org2')::uuid, 'Telefone Ruim', '11987654321', now())$$,
  '23514', null, 'telefone sem o prefixo 55 é recusado');

select * from finish();
rollback;
