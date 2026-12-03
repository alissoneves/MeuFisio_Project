begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

create function pg_temp.novo_usuario(p_id uuid, p_email text, p_meta jsonb default '{}') returns void
language sql as $f$
  insert into auth.users (id, aud, role, email, raw_user_meta_data)
  values (p_id, 'authenticated', 'authenticated', p_email, p_meta);
$f$;

select plan(7);

update public.config_app set valor = 'true'::jsonb where chave = 'cadastro_publico';
select pg_temp.novo_usuario('00000000-0000-0000-0000-0000000000a1', 'ia1@teste.local');
select pg_temp.novo_usuario('00000000-0000-0000-0000-0000000000a2', 'ia2@teste.local');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}', true);
select set_config('t.org1', public.criar_organizacao('Fisio IA Um', 'domiciliar', null, null, null)::text, true);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a2","role":"authenticated"}', true);
select set_config('t.org2', public.criar_organizacao('Fisio IA Dois', 'clinica', null, null, null)::text, true);

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}', true);
select set_config('t.uso1', public.reservar_uso_ia(current_setting('t.org1')::uuid, 'evolucao', 2, date_trunc('month', now()))::text, true);
select isnt(current_setting('t.uso1'), '', 'a primeira reserva dentro do limite devolve o id');
select isnt(public.reservar_uso_ia(current_setting('t.org1')::uuid, 'resumo', 2, date_trunc('month', now())), null, 'a segunda também');
select is(public.reservar_uso_ia(current_setting('t.org1')::uuid, 'plano', 2, date_trunc('month', now())), null, 'a terceira passa do limite e não reserva');
select is((select count(*)::int from public.uso_ia), 2, 'só duas linhas de uso foram gravadas');

select throws_ok(
  $$ select public.reservar_uso_ia(current_setting('t.org2')::uuid, 'evolucao', 100, date_trunc('month', now())) $$,
  '42501', null, 'não reserva uso na organização de outra pessoa');

select lives_ok(
  $$ select public.anotar_tokens_ia(current_setting('t.uso1')::uuid, 900, 300) $$, 'anota os tokens da reserva');
select is((select tokens_entrada from public.uso_ia where id = current_setting('t.uso1')::uuid), 900, 'os tokens ficaram gravados');

select * from finish();
rollback;
