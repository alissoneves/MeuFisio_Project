begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

create function pg_temp.novo_usuario(p_id uuid, p_email text, p_meta jsonb default '{}') returns void
language sql as $f$
  insert into auth.users (id, aud, role, email, raw_user_meta_data)
  values (p_id, 'authenticated', 'authenticated', p_email, p_meta);
$f$;

select plan(11);

update public.config_app set valor = 'true'::jsonb where chave = 'cadastro_publico';
select pg_temp.novo_usuario('00000000-0000-0000-0000-0000000000b1', 'fi1@teste.local');
select pg_temp.novo_usuario('00000000-0000-0000-0000-0000000000b2', 'fi2@teste.local');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b2","role":"authenticated"}', true);
select set_config('t.org2', public.criar_organizacao('Fisio Ficha Dois', 'clinica', null, null, null)::text, true);
insert into public.pacientes (id, org_id, nome, consentimento_em)
values ('10000000-0000-0000-0000-0000000000b2', current_setting('t.org2')::uuid, 'Paciente Dois', now());

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated"}', true);
select set_config('t.org1', public.criar_organizacao('Fisio Ficha Um', 'domiciliar', null, null, null)::text, true);
insert into public.pacientes (id, org_id, nome, consentimento_em)
values ('10000000-0000-0000-0000-0000000000b1', current_setting('t.org1')::uuid, 'Paciente Um', now());

select lives_ok(
  $$ insert into public.modelos_ficha (org_id, nome, campos)
     values (current_setting('t.org1')::uuid, 'Medidas do joelho', '[{"id":"c1","rotulo":"Flexão","tipo":"numero","unidade":"graus"}]') $$,
  'cria um modelo de ficha');
select throws_ok(
  $$ insert into public.modelos_ficha (org_id, nome, campos) values (current_setting('t.org1')::uuid, 'Vazio', '[]') $$,
  '23514', null, 'modelo sem campos é recusado');

select lives_ok(
  $$ insert into public.fichas_preenchidas (org_id, paciente_id, modelo_id, nome_modelo, campos)
     select org_id, '10000000-0000-0000-0000-0000000000b1', id, nome, '[{"rotulo":"Flexão","tipo":"numero","valor":110}]'
     from public.modelos_ficha where nome = 'Medidas do joelho' $$,
  'preenche a ficha de um paciente da própria organização');
select throws_ok(
  $$ insert into public.fichas_preenchidas (org_id, paciente_id, modelo_id, nome_modelo, campos)
     select org_id, '10000000-0000-0000-0000-0000000000b2', id, nome, '[{"rotulo":"x","tipo":"texto","valor":"a"}]'
     from public.modelos_ficha where nome = 'Medidas do joelho' $$,
  '42501', null, 'paciente de outra organização é recusado');
select throws_ok($$ update public.fichas_preenchidas set nome_modelo = 'x' $$, '42501', null, 'ficha preenchida não se altera');
select throws_ok($$ delete from public.fichas_preenchidas $$, '42501', null, 'ficha preenchida não se apaga');

select lives_ok(
  $$ insert into public.reenvios_programados (org_id, paciente_id, escala_id, intervalo_dias, proximo_em)
     values (current_setting('t.org1')::uuid, '10000000-0000-0000-0000-0000000000b1', 'end_dor', 14, current_date + 14) $$,
  'programa um lembrete de reenvio');
select throws_ok(
  $$ insert into public.reenvios_programados (org_id, paciente_id, escala_id, intervalo_dias, proximo_em)
     values (current_setting('t.org1')::uuid, '10000000-0000-0000-0000-0000000000b1', 'end_dor', 7, current_date + 7) $$,
  '23505', null, 'um lembrete por paciente e escala');
select throws_ok(
  $$ insert into public.reenvios_programados (org_id, paciente_id, escala_id, intervalo_dias, proximo_em)
     values (current_setting('t.org1')::uuid, '10000000-0000-0000-0000-0000000000b1', 'outra', 10, current_date) $$,
  '23514', null, 'intervalo fora de 7, 14 e 30 é recusado');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b2","role":"authenticated"}', true);
select is((select count(*)::int from public.modelos_ficha), 0, 'outra organização não vê os modelos');
select is((select count(*)::int from public.fichas_preenchidas) + (select count(*)::int from public.reenvios_programados), 0, 'nem as fichas nem os lembretes');

select * from finish();
rollback;
