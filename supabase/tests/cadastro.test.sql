begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(9);

-- Estado controlado: cadastro fechado e convites de teste.
update public.config_app set valor = 'false'::jsonb where chave = 'cadastro_publico';
insert into public.convites (codigo, email, usado_por, expira_em) values
  ('valido',    null,              null, now() + interval '1 day'),
  ('expirado',  null,              null, now() - interval '1 day'),
  ('usado',     null,              '00000000-0000-0000-0000-00000000dead', now() + interval '1 day'),
  ('com-email', 'certo@teste.local', null, now() + interval '1 day');

select throws_ok(
  $$insert into auth.users (id, email) values ('00000000-0000-0000-0000-000000000001', 'x@teste.local')$$,
  'P0001', 'Cadastro apenas por convite.', 'rejeita sem convite');

select throws_ok(
  $$insert into auth.users (id, email, raw_user_meta_data)
    values ('00000000-0000-0000-0000-000000000002', 'x@teste.local', '{"convite":"expirado"}')$$,
  'P0001', 'Cadastro apenas por convite.', 'rejeita convite expirado');

select throws_ok(
  $$insert into auth.users (id, email, raw_user_meta_data)
    values ('00000000-0000-0000-0000-000000000003', 'x@teste.local', '{"convite":"usado"}')$$,
  'P0001', 'Cadastro apenas por convite.', 'rejeita convite usado');

select throws_ok(
  $$insert into auth.users (id, email, raw_user_meta_data)
    values ('00000000-0000-0000-0000-000000000004', 'errado@teste.local', '{"convite":"com-email"}')$$,
  'P0001', 'Cadastro apenas por convite.', 'rejeita convite com e-mail diferente');

select lives_ok(
  $$insert into auth.users (id, email, raw_user_meta_data)
    values ('00000000-0000-0000-0000-000000000005', 'certo@teste.local', '{"convite":"com-email"}')$$,
  'aceita convite com o e-mail correto');

select lives_ok(
  $$insert into auth.users (id, email, raw_user_meta_data)
    values ('00000000-0000-0000-0000-000000000006', 'novo@teste.local', '{"convite":"valido"}')$$,
  'aceita convite válido');

select is(
  (select usado_por from public.convites where codigo = 'valido'),
  '00000000-0000-0000-0000-000000000006'::uuid,
  'convite fica com usado_por');

select results_eq(
  $$select plano, papel from public.perfis where id = '00000000-0000-0000-0000-000000000006'$$,
  $$values ('gratuito'::text, 'estudante'::text)$$,
  'perfil criado com plano gratuito e papel estudante');

-- Cadastro público ligado: aceita sem convite.
update public.config_app set valor = 'true'::jsonb where chave = 'cadastro_publico';
select lives_ok(
  $$insert into auth.users (id, email) values ('00000000-0000-0000-0000-000000000007', 'livre@teste.local')$$,
  'com cadastro_publico=true aceita sem convite');

select * from finish();
rollback;
