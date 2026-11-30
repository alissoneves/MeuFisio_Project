begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

create function pg_temp.novo_usuario(p_id uuid, p_email text, p_meta jsonb default '{}') returns void
language sql as $f$
  insert into auth.users (id, aud, role, email, raw_user_meta_data)
  values (p_id, 'authenticated', 'authenticated', p_email, p_meta);
$f$;

select plan(14);

update public.config_app set valor = 'true'::jsonb where chave = 'cadastro_publico';
select pg_temp.novo_usuario('00000000-0000-0000-0000-0000000000a1', 'x1@teste.local');
select pg_temp.novo_usuario('00000000-0000-0000-0000-0000000000a2', 'x2@teste.local');

-- Usuário 2: organização, paciente, exercício e programa.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a2","role":"authenticated"}', true);
select set_config('t.org2', public.criar_organizacao('Fisio Dois', 'clinica', null, null, null)::text, true);
insert into public.pacientes (id, org_id, nome, consentimento_em)
values ('10000000-0000-0000-0000-0000000000d2', current_setting('t.org2')::uuid, 'Paciente do Dois', now());
insert into public.exercicios (org_id, nome, regiao, objetivo, nivel)
values (current_setting('t.org2')::uuid, 'Ponte do Dois', 'Quadril', 'forca', 'iniciante');
select set_config('t.ex2', (select id::text from public.exercicios), true);
select set_config('t.prog2', public.criar_programa(
  current_setting('t.org2')::uuid, '10000000-0000-0000-0000-0000000000d2', 'Programa do Dois', null,
  '2026-12-01', null, array[1,3]::smallint[],
  jsonb_build_array(jsonb_build_object('exercicio_id', current_setting('t.ex2'), 'series', 3, 'repeticoes', 10)))::text, true);

-- Usuário 1: organização, paciente e exercício.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}', true);
select set_config('t.org1', public.criar_organizacao('Fisio Um', 'domiciliar', null, null, null)::text, true);
insert into public.pacientes (id, org_id, nome, consentimento_em)
values ('10000000-0000-0000-0000-0000000000d1', current_setting('t.org1')::uuid, 'Lourdes', now());
insert into public.exercicios (org_id, nome, regiao, objetivo, nivel, youtube_id)
values (current_setting('t.org1')::uuid, 'Ponte', 'Quadril', 'forca', 'iniciante', 'dQw4w9WgXcQ');
select set_config('t.ex1', (select id::text from public.exercicios), true);

select throws_ok(
  format($$insert into public.exercicios (org_id, nome, regiao, objetivo, nivel) values (%L, 'X', 'Y', 'forca', 'iniciante')$$, current_setting('t.org2')),
  '42501', null, 'exercício não é criado em outra organização');
select throws_ok(
  format($$insert into public.exercicios (org_id, nome, regiao, objetivo, nivel, youtube_id) values (%L, 'X', 'Y', 'forca', 'iniciante', 'curto')$$, current_setting('t.org1')),
  '23514', null, 'vídeo precisa de ID do YouTube válido');

select set_config('t.prog1', public.criar_programa(
  current_setting('t.org1')::uuid, '10000000-0000-0000-0000-0000000000d1', 'Fase 1', null,
  '2026-12-01', null, array[1,3,5]::smallint[],
  jsonb_build_array(jsonb_build_object('exercicio_id', current_setting('t.ex1'), 'series', 3, 'repeticoes', 10), jsonb_build_object('exercicio_id', current_setting('t.ex1'), 'tempo_seg', 30)))::text, true);
select is((select count(*)::int from public.programa_itens where programa_id = current_setting('t.prog1')::uuid), 2,
  'criar_programa grava o programa e os itens');
select throws_ok(
  format($$select public.criar_programa(%L, '10000000-0000-0000-0000-0000000000d1', 'Y', null, '2026-12-01', null, array[1]::smallint[],
     jsonb_build_array(jsonb_build_object('exercicio_id', %L, 'series', 1)))$$, current_setting('t.org1'), current_setting('t.ex2')),
  '42501', null, 'programa não usa exercício de outra organização');
select throws_ok(
  format($$select public.criar_programa(%L, '10000000-0000-0000-0000-0000000000d2', 'Y', null, '2026-12-01', null, array[1]::smallint[],
     jsonb_build_array(jsonb_build_object('exercicio_id', %L, 'series', 1)))$$, current_setting('t.org1'), current_setting('t.ex1')),
  '42501', null, 'programa não aceita paciente de outra organização');
select throws_ok(
  $$update public.programas set nome = 'outro'$$, '42501', null, 'o cliente só altera "ativo" no programa');
select throws_ok(
  format($$insert into public.registros_execucao (org_id, programa_id, data) values (%L, %L, '2026-12-01')$$, current_setting('t.org1'), current_setting('t.prog1')),
  '42501', null, 'o cliente não grava registro de execução');
select throws_ok(
  format($$select public.registrar_execucao(%L, %L, '2026-12-01', '{}', 3::smallint, null)$$, current_setting('t.prog1'), current_setting('t.org1')),
  '42501', null, 'só o servidor executa registrar_execucao');
select lives_ok(
  format($$insert into public.links_publicos (token_hash, org_id, tipo, alvo_id, expira_em) values ('h-p-1', %L, 'p', %L, now() + interval '90 days')$$, current_setting('t.org1'), current_setting('t.prog1')),
  'link tipo p para programa da própria organização');
select throws_ok(
  format($$insert into public.links_publicos (token_hash, org_id, tipo, alvo_id, expira_em) values ('h-p-2', %L, 'p', %L, now() + interval '90 days')$$, current_setting('t.org1'), current_setting('t.prog2')),
  '42501', null, 'link tipo p não aponta para programa de outra organização');

-- O servidor (service role) registra o dia: duas vezes no mesmo dia continua um registro só.
select set_config('t.item1', (select id::text from public.programa_itens where programa_id = current_setting('t.prog1')::uuid order by ordem limit 1), true);
reset role;
select public.registrar_execucao(current_setting('t.prog1')::uuid, current_setting('t.org1')::uuid, '2026-12-01',
  array[current_setting('t.item1')::uuid], 4::smallint, 'ok');
select public.registrar_execucao(current_setting('t.prog1')::uuid, current_setting('t.org1')::uuid, '2026-12-01',
  array[current_setting('t.item1')::uuid], 6::smallint, 'de novo');
select is((select count(*)::int from public.registros_execucao where programa_id = current_setting('t.prog1')::uuid), 1,
  'registrar duas vezes no mesmo dia não duplica');
select throws_ok(
  format($$select public.registrar_execucao(%L, %L, '2026-12-02', array[%L]::uuid[], 3::smallint, null)$$,
    current_setting('t.prog1'), current_setting('t.org1'), current_setting('t.ex1')),
  'P0001', null, 'item que não é do programa é recusado');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a2","role":"authenticated"}', true);
select is(
  (select (select count(*) from public.programas where org_id = current_setting('t.org1')::uuid)
        + (select count(*) from public.registros_execucao where org_id = current_setting('t.org1')::uuid)
        + (select count(*) from public.exercicios where org_id = current_setting('t.org1')::uuid))::int,
  0, 'o outro usuário não enxerga exercícios, programas nem registros da primeira organização');

reset role;
set local role anon;
select throws_ok($$select count(*) from public.exercicios$$, '42501', null, 'anônimo não lê exercícios');

select * from finish();
rollback;
