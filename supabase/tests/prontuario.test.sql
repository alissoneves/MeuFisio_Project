begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

create function pg_temp.novo_usuario(p_id uuid, p_email text, p_meta jsonb default '{}') returns void
language sql as $f$
  insert into auth.users (id, aud, role, email, raw_user_meta_data)
  values (p_id, 'authenticated', 'authenticated', p_email, p_meta);
$f$;

select plan(24);

update public.config_app set valor = 'true'::jsonb where chave = 'cadastro_publico';
select pg_temp.novo_usuario('00000000-0000-0000-0000-0000000000e1', 'e1@teste.local');
select pg_temp.novo_usuario('00000000-0000-0000-0000-0000000000e2', 'e2@teste.local');

-- Usuário 2: organização, paciente e atendimento.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000e2","role":"authenticated"}', true);
select set_config('t.org2', public.criar_organizacao('Fisio Dois', 'clinica', null, null, null)::text, true);
insert into public.pacientes (id, org_id, nome, consentimento_em)
values ('10000000-0000-0000-0000-0000000000b2', current_setting('t.org2')::uuid, 'Paciente do Dois', now());
insert into public.atendimentos (id, org_id, paciente_id, inicio)
values ('20000000-0000-0000-0000-0000000000a2', current_setting('t.org2')::uuid,
        '10000000-0000-0000-0000-0000000000b2', '2026-12-01 10:00-03');

-- Usuário 1: organização, paciente e cinco atendimentos.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000e1","role":"authenticated"}', true);
select set_config('t.org1', public.criar_organizacao('Fisio Um', 'domiciliar', null, null, null)::text, true);
insert into public.pacientes (id, org_id, nome, consentimento_em)
values ('10000000-0000-0000-0000-0000000000b1', current_setting('t.org1')::uuid, 'Lourdes Pereira', now());
insert into public.atendimentos (id, org_id, paciente_id, inicio) values
  ('20000000-0000-0000-0000-0000000000a1', current_setting('t.org1')::uuid, '10000000-0000-0000-0000-0000000000b1', '2026-12-01 09:00-03'),
  ('20000000-0000-0000-0000-0000000000a3', current_setting('t.org1')::uuid, '10000000-0000-0000-0000-0000000000b1', '2026-12-02 09:00-03'),
  ('20000000-0000-0000-0000-0000000000a4', current_setting('t.org1')::uuid, '10000000-0000-0000-0000-0000000000b1', '2026-12-03 09:00-03'),
  ('20000000-0000-0000-0000-0000000000a5', current_setting('t.org1')::uuid, '10000000-0000-0000-0000-0000000000b1', '2026-12-04 09:00-03');

select lives_ok(
  $$insert into public.evolucoes (org_id, paciente_id, atendimento_id, subjetivo)
    values (current_setting('t.org1')::uuid, '10000000-0000-0000-0000-0000000000b1', '20000000-0000-0000-0000-0000000000a1', 'Dor lombar 6/10')$$,
  'membro cria o rascunho da evolução');

select throws_ok(
  $$insert into public.evolucoes (org_id, paciente_id, atendimento_id, subjetivo)
    values (current_setting('t.org1')::uuid, '10000000-0000-0000-0000-0000000000b2', '20000000-0000-0000-0000-0000000000a3', 'x')$$,
  '42501', null, 'paciente de outra organização é recusado');

select throws_ok(
  $$insert into public.evolucoes (org_id, paciente_id, atendimento_id, subjetivo)
    values (current_setting('t.org1')::uuid, '10000000-0000-0000-0000-0000000000b1', '20000000-0000-0000-0000-0000000000a2', 'x')$$,
  '42501', null, 'atendimento de outra organização é recusado');

select throws_ok(
  $$insert into public.evolucoes (org_id, paciente_id, atendimento_id, subjetivo)
    values (current_setting('t.org1')::uuid, '10000000-0000-0000-0000-0000000000b1', '20000000-0000-0000-0000-0000000000a1', 'outra')$$,
  '23505', null, 'só há uma evolução por atendimento');

select throws_ok(
  $$insert into public.evolucoes (org_id, paciente_id, atendimento_id, subjetivo, dor)
    values (current_setting('t.org1')::uuid, '10000000-0000-0000-0000-0000000000b1', '20000000-0000-0000-0000-0000000000a3', 'x', 11)$$,
  '23514', null, 'dor acima de 10 é recusada');

select throws_ok(
  $$insert into public.evolucoes (org_id, paciente_id, atendimento_id, subjetivo, condutas)
    values (current_setting('t.org1')::uuid, '10000000-0000-0000-0000-0000000000b1', '20000000-0000-0000-0000-0000000000a3', 'x', array_fill('c'::text, array[21]))$$,
  '23514', null, 'mais de 20 condutas é recusado');

select throws_ok(
  $$insert into public.evolucoes (org_id, paciente_id, atendimento_id, assinada_em)
    values (current_setting('t.org1')::uuid, '10000000-0000-0000-0000-0000000000b1', '20000000-0000-0000-0000-0000000000a3', now())$$,
  '23514', null, 'assinar sem nenhum campo SOAP é recusado');

-- Evolução do atendimento a4: rascunho e depois assinatura com data forjada.
insert into public.evolucoes (org_id, paciente_id, atendimento_id, subjetivo)
values (current_setting('t.org1')::uuid, '10000000-0000-0000-0000-0000000000b1', '20000000-0000-0000-0000-0000000000a4', 'Melhora geral');
update public.evolucoes set assinada_em = '2000-01-01' where atendimento_id = '20000000-0000-0000-0000-0000000000a4';

select ok(
  (select assinada_em > now() - interval '1 day' and assinada_por = '00000000-0000-0000-0000-0000000000e1'
     from public.evolucoes where atendimento_id = '20000000-0000-0000-0000-0000000000a4'),
  'assinar grava a data e o autor pelo servidor, ignorando a data enviada');

select throws_ok(
  $$update public.evolucoes set subjetivo = 'mudei' where atendimento_id = '20000000-0000-0000-0000-0000000000a4'$$,
  'P0001', null, 'evolução assinada não pode ser alterada');

select throws_ok(
  $$delete from public.evolucoes where atendimento_id = '20000000-0000-0000-0000-0000000000a4'$$,
  '42501', null, 'evolução não é apagada');

select throws_ok(
  $$update public.evolucoes set atendimento_id = '20000000-0000-0000-0000-0000000000a3' where atendimento_id = '20000000-0000-0000-0000-0000000000a1'$$,
  '42501', null, 'atendimento_id não é alterável');

select throws_ok(
  $$update public.evolucoes set paciente_id = '10000000-0000-0000-0000-0000000000b2' where atendimento_id = '20000000-0000-0000-0000-0000000000a1'$$,
  '42501', null, 'paciente_id não é alterável');

select throws_ok(
  $$insert into public.adendos (org_id, evolucao_id, texto)
    select org_id, id, 'tentativa' from public.evolucoes where atendimento_id = '20000000-0000-0000-0000-0000000000a1'$$,
  '42501', null, 'adendo em evolução não assinada é recusado');

select lives_ok(
  $$insert into public.adendos (org_id, evolucao_id, texto)
    select org_id, id, 'Correção: dor era 5/10' from public.evolucoes where atendimento_id = '20000000-0000-0000-0000-0000000000a4'$$,
  'adendo em evolução assinada é aceito');

select lives_ok(
  $$insert into public.adendos (org_id, evolucao_id, texto, autor_id, criado_em)
    select org_id, id, 'Adendo com autor forjado', '00000000-0000-0000-0000-0000000000e2', '2000-01-01'
      from public.evolucoes where atendimento_id = '20000000-0000-0000-0000-0000000000a4'$$,
  'adendo com autor e data forjados é aceito, mas corrigido pelo servidor');

select ok(
  (select autor_id = '00000000-0000-0000-0000-0000000000e1' and criado_em > now() - interval '1 day'
     from public.adendos where texto = 'Adendo com autor forjado'),
  'o servidor grava o autor e a data reais do adendo');

select throws_ok(
  $$update public.adendos set texto = 'editado'$$, '42501', null, 'adendo não é editável');

select throws_ok(
  $$delete from public.adendos$$, '42501', null, 'adendo não é apagável');

select lives_ok(
  $$insert into public.uso_ia (org_id, tipo, tokens_entrada, tokens_saida)
    values (current_setting('t.org1')::uuid, 'evolucao', 1200, 400)$$,
  'membro registra o uso de IA da própria organização');

select throws_ok(
  $$insert into public.uso_ia (org_id, tipo, tokens_entrada, tokens_saida)
    values (current_setting('t.org2')::uuid, 'evolucao', 1, 1)$$,
  '42501', null, 'uso de IA não é registrado em outra organização');

select is((select valor from public.config_app where chave = 'ia_limite_mensal'), '100'::jsonb, 'limite mensal de IA padrão');

-- Insert já assinado, com datas antedatadas: o servidor define as duas.
insert into public.evolucoes (org_id, paciente_id, atendimento_id, subjetivo, assinada_em, criado_em)
values (current_setting('t.org1')::uuid, '10000000-0000-0000-0000-0000000000b1', '20000000-0000-0000-0000-0000000000a5', 'Nasceu assinada', '2000-01-01', '2000-01-01');

select ok(
  (select assinada_em > now() - interval '1 day' and criado_em > now() - interval '1 day'
     from public.evolucoes where atendimento_id = '20000000-0000-0000-0000-0000000000a5'),
  'insert já assinado e antedatado grava as datas do servidor');

-- Usuário 2 não enxerga nada do usuário 1.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000e2","role":"authenticated"}', true);

select is(
  (select (select count(*) from public.evolucoes) + (select count(*) from public.adendos) + (select count(*) from public.uso_ia))::int,
  0, 'usuário 2 não enxerga evoluções, adendos nem uso de IA do usuário 1');

-- Anônimo não acessa nada.
reset role;
set local role anon;
select throws_ok($$select count(*) from public.evolucoes$$, '42501', null, 'anônimo não lê evoluções');

select * from finish();
rollback;
