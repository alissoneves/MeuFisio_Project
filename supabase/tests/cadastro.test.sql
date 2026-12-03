begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

-- Único ponto que insere em auth.users (colunas mínimas documentadas).
create function pg_temp.novo_usuario(p_id uuid, p_email text, p_meta jsonb default '{}') returns void
language sql as $f$
  insert into auth.users (id, aud, role, email, raw_user_meta_data)
  values (p_id, 'authenticated', 'authenticated', p_email, p_meta);
$f$;

select plan(11);

-- Usuário prévio (dono do convite "usado"), criado com cadastro público aberto.
update public.config_app set valor = 'true'::jsonb where chave = 'cadastro_publico';
select pg_temp.novo_usuario('00000000-0000-0000-0000-00000000dead'::uuid, 'previo@teste.local');

-- Estado controlado: cadastro fechado e convites de teste.
update public.config_app set valor = 'false'::jsonb where chave = 'cadastro_publico';
insert into public.convites (codigo, email, usado_por, expira_em) values
  ('valido',    null,              null, now() + interval '1 day'),
  ('expirado',  null,              null, now() - interval '1 day'),
  ('usado',     null,              '00000000-0000-0000-0000-00000000dead', now() + interval '1 day'),
  ('com-email', 'certo@teste.local', null, now() + interval '1 day');
-- Convite cujo usuário foi apagado: usado_por volta a null (on delete set null), usado_em fica.
insert into public.convites (codigo, email, usado_por, usado_em, expira_em) values
  ('liberado', null, null, now() - interval '1 hour', now() + interval '1 day');

select throws_ok(
  $$select pg_temp.novo_usuario('00000000-0000-0000-0000-000000000001'::uuid, 'x@teste.local')$$,
  'P0001', 'Cadastro apenas por convite.', 'rejeita sem convite');

select throws_ok(
  $$select pg_temp.novo_usuario('00000000-0000-0000-0000-000000000002'::uuid, 'x@teste.local', '{"convite":"expirado"}'::jsonb)$$,
  'P0001', 'Cadastro apenas por convite.', 'rejeita convite expirado');

select throws_ok(
  $$select pg_temp.novo_usuario('00000000-0000-0000-0000-000000000003'::uuid, 'x@teste.local', '{"convite":"usado"}'::jsonb)$$,
  'P0001', 'Cadastro apenas por convite.', 'rejeita convite usado');

select throws_ok(
  $$select pg_temp.novo_usuario('00000000-0000-0000-0000-000000000004'::uuid, 'errado@teste.local', '{"convite":"com-email"}'::jsonb)$$,
  'P0001', 'Cadastro apenas por convite.', 'rejeita convite com e-mail diferente');

select lives_ok(
  $$select pg_temp.novo_usuario('00000000-0000-0000-0000-000000000005'::uuid, 'certo@teste.local', '{"convite":"com-email"}'::jsonb)$$,
  'aceita convite com o e-mail correto');

select lives_ok(
  $$select pg_temp.novo_usuario('00000000-0000-0000-0000-000000000006'::uuid, 'novo@teste.local', '{"convite":"valido"}'::jsonb)$$,
  'aceita convite válido');

select is(
  (select usado_por from public.convites where codigo = 'valido'),
  '00000000-0000-0000-0000-000000000006'::uuid,
  'convite fica com usado_por');

select throws_ok(
  $$select pg_temp.novo_usuario('00000000-0000-0000-0000-000000000008'::uuid, 'outro@teste.local', '{"convite":"valido"}'::jsonb)$$,
  'P0001', 'Cadastro apenas por convite.', 'rejeita segundo usuário com convite já usado');

select results_eq(
  $$select plano, papel from public.perfis where id = '00000000-0000-0000-0000-000000000006'$$,
  $$values ('gratuito'::text, 'estudante'::text)$$,
  'perfil criado com plano gratuito e papel estudante');

select throws_ok(
  $$select pg_temp.novo_usuario('00000000-0000-0000-0000-000000000009'::uuid, 'y@teste.local', '{"convite":"liberado"}'::jsonb)$$,
  'P0001', 'Cadastro apenas por convite.', 'rejeita convite já usado por usuário apagado');

-- Cadastro público ligado: aceita sem convite.
update public.config_app set valor = 'true'::jsonb where chave = 'cadastro_publico';
select lives_ok(
  $$select pg_temp.novo_usuario('00000000-0000-0000-0000-000000000007'::uuid, 'livre@teste.local')$$,
  'com cadastro_publico=true aceita sem convite');

select * from finish();
rollback;
