begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

-- Único ponto que insere em auth.users (colunas mínimas documentadas).
create function pg_temp.novo_usuario(p_id uuid, p_email text, p_meta jsonb default '{}') returns void
language sql as $f$
  insert into auth.users (id, aud, role, email, raw_user_meta_data)
  values (p_id, 'authenticated', 'authenticated', p_email, p_meta);
$f$;

select plan(15);

-- Cadastro público ligado só dentro desta transação, para criar usuários de teste.
update public.config_app set valor = 'true'::jsonb where chave = 'cadastro_publico';
select pg_temp.novo_usuario('00000000-0000-0000-0000-0000000000a1', 'a@teste.local');
select pg_temp.novo_usuario('00000000-0000-0000-0000-0000000000b1', 'b@teste.local');
select pg_temp.novo_usuario('00000000-0000-0000-0000-0000000000c1', 'revisor@teste.local');
update public.perfis set papel = 'revisor' where id = '00000000-0000-0000-0000-0000000000c1';

-- Usuário A: três casos, numero 1, 2, 3.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}', true);

insert into public.casos (id, usuario_id, estado, versao_conteudo, queixa) values
  ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000a1', '{}', 'v1', 'dor no ombro'),
  ('10000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-0000000000a1', '{}', 'v1', ''),
  ('10000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-0000000000a1', '{}', 'v1', '');

select is(
  (select array_agg(numero order by numero) from public.casos where usuario_id = '00000000-0000-0000-0000-0000000000a1'),
  array[1, 2, 3],
  'numero vira 1, 2, 3 por usuário');

-- Usuário B: não vê, não altera e não apaga casos de A; numero reinicia em 1.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated"}', true);

select is((select count(*)::int from public.casos), 0, 'B não lê casos de A');

update public.casos set queixa = 'invadido';
select is(
  (select count(*)::int from public.casos where queixa = 'invadido'), 0,
  'B não altera casos de A');

delete from public.casos;

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}', true);
select is((select count(*)::int from public.casos), 3, 'casos de A sobrevivem ao delete de B');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated"}', true);

select throws_ok(
  $$insert into public.casos (id, usuario_id, estado, versao_conteudo)
    values ('10000000-0000-0000-0000-000000000009', '00000000-0000-0000-0000-0000000000a1', '{}', 'v1')$$,
  '42501', null, 'B não insere caso em nome de A');

insert into public.casos (id, usuario_id, estado, versao_conteudo)
values ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000b1', '{}', 'v1');
select is((select numero from public.casos), 1, 'numero de B começa em 1');

-- Estudante não grava revisoes/videos.
select throws_ok(
  $$insert into public.revisoes (item, hash) values ('pergunta:x.y', 'h')$$,
  '42501', null, 'estudante não grava revisoes');
select throws_ok(
  $$insert into public.videos (teste_id, youtube_id) values ('t1', 'abcdefghijk')$$,
  '42501', null, 'estudante não grava videos');

-- Revisor.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c1","role":"authenticated"}', true);

select lives_ok(
  $$insert into public.revisoes (item, hash, revisado_por) values ('pergunta:x.y', 'h', '00000000-0000-0000-0000-0000000000c1')$$,
  'revisor grava revisoes');
select lives_ok(
  $$insert into public.videos (teste_id, youtube_id) values ('t1', 'abcdefghijk')$$,
  'revisor grava videos');
select lives_ok(
  $$insert into public.sugestoes (item, texto, autor) values ('pergunta:x.y', 'sugestão ok', '00000000-0000-0000-0000-0000000000c1')$$,
  'revisor grava sugestoes');
select throws_ok(
  $$insert into public.liberacoes (item, liberado) values ('area:ombro', true)$$,
  '42501', null, 'revisor não grava liberacoes');
select throws_ok(
  $$insert into public.config_app (chave, valor) values ('x', '1'::jsonb)$$,
  '42501', null, 'revisor não grava config_app');

-- youtube_id inválido é rejeitado.
select throws_ok(
  $$insert into public.videos (teste_id, youtube_id) values ('t2', 'curto')$$,
  '23514', null, 'youtube_id inválido é rejeitado');

-- Direito de exclusão: apagar o usuário remove seus casos.
reset role;
delete from auth.users where id = '00000000-0000-0000-0000-0000000000a1';
select is(
  (select count(*)::int from public.casos where usuario_id = '00000000-0000-0000-0000-0000000000a1'), 0,
  'excluir usuário remove seus casos');

select * from finish();
rollback;
