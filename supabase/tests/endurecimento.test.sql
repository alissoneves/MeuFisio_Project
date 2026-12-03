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
select pg_temp.novo_usuario('00000000-0000-0000-0000-0000000000c1', 'en1@teste.local');
select pg_temp.novo_usuario('00000000-0000-0000-0000-0000000000c2', 'en2@teste.local');

set local role authenticated;
-- Organização 2: paciente, atendimento, pacote e categoria que a organização 1 não pode referenciar.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c2","role":"authenticated"}', true);
select set_config('t.org2', public.criar_organizacao('Fisio End Dois', 'clinica', null, null, null)::text, true);
insert into public.pacientes (id, org_id, nome, consentimento_em)
values ('10000000-0000-0000-0000-0000000000c2', current_setting('t.org2')::uuid, 'Paciente Dois', now());
insert into public.atendimentos (id, org_id, paciente_id, inicio)
values ('20000000-0000-0000-0000-0000000000c2', current_setting('t.org2')::uuid, '10000000-0000-0000-0000-0000000000c2', '2026-12-01 10:00-03');
insert into public.pacotes (org_id, paciente_id, nome, sessoes_total)
values (current_setting('t.org2')::uuid, '10000000-0000-0000-0000-0000000000c2', 'Pacote 10', 10);
insert into public.categorias_exercicio (org_id, nome, termos)
values (current_setting('t.org2')::uuid, 'Neuro', 'x');
select set_config('t.pacote2', (select id::text from public.pacotes limit 1), true);
select set_config('t.cat2', (select id::text from public.categorias_exercicio limit 1), true);

-- Organização 1.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c1","role":"authenticated"}', true);
select set_config('t.org1', public.criar_organizacao('Fisio End Um', 'domiciliar', null, null, null)::text, true);
insert into public.pacientes (id, org_id, nome, consentimento_em)
values ('10000000-0000-0000-0000-0000000000c1', current_setting('t.org1')::uuid, 'Paciente Um', now());
insert into public.modelos_ficha (org_id, nome, campos)
values (current_setting('t.org1')::uuid, 'Medidas', '[{"id":"c1","rotulo":"Flexão","tipo":"numero"}]');
select set_config('t.modelo1', (select id::text from public.modelos_ficha limit 1), true);

select throws_ok(
  $$ insert into public.atendimentos (org_id, paciente_id, inicio, pacote_id)
     values (current_setting('t.org1')::uuid, '10000000-0000-0000-0000-0000000000c1', '2026-12-02 10:00-03', current_setting('t.pacote2')::uuid) $$,
  '42501', null, 'atendimento não aponta para pacote de outra organização');
select throws_ok(
  $$ insert into public.atendimentos (org_id, paciente_id, inicio, reposicao_de)
     values (current_setting('t.org1')::uuid, '10000000-0000-0000-0000-0000000000c1', '2026-12-02 11:00-03', '20000000-0000-0000-0000-0000000000c2') $$,
  '42501', null, 'atendimento não é reposição de aula de outra organização');
select throws_ok(
  $$ insert into public.exercicios (org_id, nome, categoria_id)
     values (current_setting('t.org1')::uuid, 'Ponte', current_setting('t.cat2')::uuid) $$,
  '42501', null, 'exercício não usa categoria de outra organização');

insert into public.atendimentos (id, org_id, paciente_id, inicio)
values ('20000000-0000-0000-0000-0000000000c1', current_setting('t.org1')::uuid, '10000000-0000-0000-0000-0000000000c1', '2026-12-03 10:00-03');
select lives_ok(
  $$ insert into public.atendimentos (org_id, paciente_id, inicio, reposicao_de)
     values (current_setting('t.org1')::uuid, '10000000-0000-0000-0000-0000000000c1', '2026-12-04 10:00-03', '20000000-0000-0000-0000-0000000000c1') $$,
  'reposição de uma aula da própria organização continua permitida');
select lives_ok(
  $$ insert into public.pacotes (org_id, paciente_id, nome, sessoes_total)
     values (current_setting('t.org1')::uuid, '10000000-0000-0000-0000-0000000000c1', 'Pacote 5', 5);
     insert into public.atendimentos (org_id, paciente_id, inicio, pacote_id)
     select org_id, paciente_id, '2026-12-05 10:00-03', id from public.pacotes where nome = 'Pacote 5' $$,
  'atendimento com pacote da própria organização continua permitido');

select lives_ok(
  $$ insert into public.exercicios (org_id, nome) values (current_setting('t.org1')::uuid, 'Ponte') $$, 'exercício comum continua entrando');
select cmp_ok(
  (select count(*)::int from public.auditoria where tabela = 'exercicios' and org_id = current_setting('t.org1')::uuid), '>=', 1,
  'gravar exercício deixa registro na auditoria');

update public.modelos_ficha set ativo = false where id = current_setting('t.modelo1')::uuid;
select throws_ok(
  $$ insert into public.fichas_preenchidas (org_id, paciente_id, modelo_id, nome_modelo, campos)
     values (current_setting('t.org1')::uuid, '10000000-0000-0000-0000-0000000000c1', current_setting('t.modelo1')::uuid, 'Medidas', '[{"rotulo":"Flexão","tipo":"numero","valor":1}]') $$,
  '42501', null, 'ficha com modelo arquivado é recusada pelo banco');
update public.modelos_ficha set ativo = true where id = current_setting('t.modelo1')::uuid;
update public.pacientes set ativo = false where id = '10000000-0000-0000-0000-0000000000c1';
select throws_ok(
  $$ insert into public.fichas_preenchidas (org_id, paciente_id, modelo_id, nome_modelo, campos)
     values (current_setting('t.org1')::uuid, '10000000-0000-0000-0000-0000000000c1', current_setting('t.modelo1')::uuid, 'Medidas', '[{"rotulo":"Flexão","tipo":"numero","valor":1}]') $$,
  '42501', null, 'ficha para paciente arquivado é recusada pelo banco');
select throws_ok(
  $$ insert into public.reenvios_programados (org_id, paciente_id, escala_id, intervalo_dias, proximo_em)
     values (current_setting('t.org1')::uuid, '10000000-0000-0000-0000-0000000000c1', 'end_dor', 7, current_date) $$,
  '42501', null, 'lembrete para paciente arquivado é recusado pelo banco');

select ok(
  exists (select 1 from pg_trigger where tgname = 'avaliacoes_auditar') and exists (select 1 from pg_trigger where tgname = 'programas_auditar'),
  'as tabelas de avaliação e de programa têm gatilho de auditoria');

select * from finish();
rollback;
