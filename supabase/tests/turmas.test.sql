begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

create function pg_temp.novo_usuario(p_id uuid, p_email text, p_meta jsonb default '{}') returns void
language sql as $f$
  insert into auth.users (id, aud, role, email, raw_user_meta_data)
  values (p_id, 'authenticated', 'authenticated', p_email, p_meta);
$f$;

select plan(18);

update public.config_app set valor = 'true'::jsonb where chave = 'cadastro_publico';
select pg_temp.novo_usuario('00000000-0000-0000-0000-0000000000e1', 'e1@teste.local');
select pg_temp.novo_usuario('00000000-0000-0000-0000-0000000000e2', 'e2@teste.local');

-- Usuário 2: organização, paciente e uma turma (para os testes entre organizações).
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000e2","role":"authenticated"}', true);
select set_config('t.org2', public.criar_organizacao('Estudio Dois', 'pilates', null, null, null)::text, true);
insert into public.pacientes (id, org_id, nome, consentimento_em)
values ('10000000-0000-0000-0000-0000000000b2', current_setting('t.org2')::uuid, 'Aluno do Dois', now());
insert into public.turmas (id, org_id, nome, dia_semana, hora, capacidade)
values ('30000000-0000-0000-0000-0000000000c2', current_setting('t.org2')::uuid, 'Turma do Dois', 2, '18:00', 4);

-- Usuário 1: organização e três alunos.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000e1","role":"authenticated"}', true);
select set_config('t.org1', public.criar_organizacao('Estudio Um', 'pilates', null, null, null)::text, true);
insert into public.pacientes (id, org_id, nome, consentimento_em) values
  ('10000000-0000-0000-0000-0000000000b1', current_setting('t.org1')::uuid, 'Aluna Um', now()),
  ('10000000-0000-0000-0000-0000000000b3', current_setting('t.org1')::uuid, 'Aluna Tres', now()),
  ('10000000-0000-0000-0000-0000000000b4', current_setting('t.org1')::uuid, 'Aluna Quatro', now());

select lives_ok(
  $$insert into public.turmas (id, org_id, nome, dia_semana, hora, capacidade) values
    ('30000000-0000-0000-0000-0000000000c1', current_setting('t.org1')::uuid, 'Terça 18h', 2, '18:00', 2),
    ('30000000-0000-0000-0000-0000000000c3', current_setting('t.org1')::uuid, 'Quarta 19h', 3, '19:00', 5)$$,
  'membro cria turmas');

select lives_ok(
  $$insert into public.turma_alunos (org_id, turma_id, paciente_id)
    values (current_setting('t.org1')::uuid, '30000000-0000-0000-0000-0000000000c1', '10000000-0000-0000-0000-0000000000b1')$$,
  'membro inclui aluno da própria organização na turma');

select throws_ok(
  $$insert into public.turma_alunos (org_id, turma_id, paciente_id)
    values (current_setting('t.org1')::uuid, '30000000-0000-0000-0000-0000000000c1', '10000000-0000-0000-0000-0000000000b2')$$,
  '42501', null, 'aluno de outra organização é recusado');

select throws_ok(
  $$insert into public.turmas (org_id, nome, dia_semana, hora, capacidade)
    values (current_setting('t.org1')::uuid, 'Vazia', 2, '18:00', 0)$$,
  '23514', null, 'capacidade 0 é recusada');

select throws_ok(
  $$insert into public.turmas (org_id, nome, dia_semana, hora, capacidade)
    values (current_setting('t.org1')::uuid, 'Lotada', 2, '18:00', 31)$$,
  '23514', null, 'capacidade 31 é recusada');

select throws_ok(
  $$insert into public.turmas (org_id, nome, dia_semana, hora, capacidade)
    values (current_setting('t.org1')::uuid, 'Dia ruim', 7, '18:00', 5)$$,
  '23514', null, 'dia da semana 7 é recusado');

select throws_ok(
  $$insert into public.atendimentos (org_id, paciente_id, inicio, tipo, turma_id)
    values (current_setting('t.org1')::uuid, '10000000-0000-0000-0000-0000000000b1', '2026-12-01 18:00-03', 'aula',
            '30000000-0000-0000-0000-0000000000c2')$$,
  '42501', null, 'aula não aponta para turma de outra organização');

select lives_ok(
  $$insert into public.atendimentos (id, org_id, paciente_id, inicio, tipo, turma_id) values
    ('20000000-0000-0000-0000-0000000000a1', current_setting('t.org1')::uuid, '10000000-0000-0000-0000-0000000000b1', '2026-12-01 18:00-03', 'aula', '30000000-0000-0000-0000-0000000000c1')$$,
  'primeira aula da turma de 2 vagas');

select lives_ok(
  $$insert into public.atendimentos (org_id, paciente_id, inicio, tipo, turma_id)
    values (current_setting('t.org1')::uuid, '10000000-0000-0000-0000-0000000000b3', '2026-12-01 18:00-03', 'aula', '30000000-0000-0000-0000-0000000000c1')$$,
  'segunda aula da turma de 2 vagas');

select throws_ok(
  $$insert into public.atendimentos (org_id, paciente_id, inicio, tipo, turma_id)
    values (current_setting('t.org1')::uuid, '10000000-0000-0000-0000-0000000000b4', '2026-12-01 18:00-03', 'aula', '30000000-0000-0000-0000-0000000000c1')$$,
  'P0001', null, 'a terceira aula no mesmo horário passa da capacidade');

select lives_ok(
  $$update public.atendimentos set status = 'cancelado' where id = '20000000-0000-0000-0000-0000000000a1'$$,
  'cancelar uma aula');

select lives_ok(
  $$insert into public.atendimentos (org_id, paciente_id, inicio, tipo, turma_id)
    values (current_setting('t.org1')::uuid, '10000000-0000-0000-0000-0000000000b4', '2026-12-01 18:00-03', 'aula', '30000000-0000-0000-0000-0000000000c1')$$,
  'a vaga da aula cancelada fica livre');

select lives_ok(
  $$insert into public.atendimentos (org_id, paciente_id, inicio, tipo, turma_id)
    values (current_setting('t.org1')::uuid, '10000000-0000-0000-0000-0000000000b3', '2026-12-01 18:00-03', 'aula', '30000000-0000-0000-0000-0000000000c1')
    on conflict (turma_id, paciente_id, inicio) do nothing$$,
  'gerar de novo uma aula existente numa turma cheia não falha');

select throws_ok(
  $$insert into public.atendimentos (org_id, paciente_id, inicio, tipo, turma_id) values
    (current_setting('t.org1')::uuid, '10000000-0000-0000-0000-0000000000b1', '2026-12-02 19:00-03', 'aula', '30000000-0000-0000-0000-0000000000c3'),
    (current_setting('t.org1')::uuid, '10000000-0000-0000-0000-0000000000b1', '2026-12-02 19:00-03', 'aula', '30000000-0000-0000-0000-0000000000c3')$$,
  '23505', null, 'o mesmo aluno não tem duas aulas iguais na turma');

select throws_ok(
  $$update public.atendimentos set turma_id = null where id = '20000000-0000-0000-0000-0000000000a1'$$,
  '42501', null, 'turma_id não é alterável');

select throws_ok(
  $$update public.atendimentos set reposicao_de = '20000000-0000-0000-0000-0000000000a1' where id = '20000000-0000-0000-0000-0000000000a1'$$,
  '42501', null, 'reposicao_de não é alterável');

-- Usuário 2 não enxerga as turmas do usuário 1.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000e2","role":"authenticated"}', true);
select is((select count(*)::int from public.turmas where org_id = current_setting('t.org1')::uuid), 0,
  'usuário 2 não enxerga turmas do usuário 1');

reset role;
set local role anon;
select throws_ok($$select count(*) from public.turmas$$, '42501', null, 'anônimo não lê turmas');

select * from finish();
rollback;
