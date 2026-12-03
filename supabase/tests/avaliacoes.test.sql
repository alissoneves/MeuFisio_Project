begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

create function pg_temp.novo_usuario(p_id uuid, p_email text, p_meta jsonb default '{}') returns void
language sql as $f$
  insert into auth.users (id, aud, role, email, raw_user_meta_data)
  values (p_id, 'authenticated', 'authenticated', p_email, p_meta);
$f$;

select plan(10);

update public.config_app set valor = 'true'::jsonb where chave = 'cadastro_publico';
select pg_temp.novo_usuario('00000000-0000-0000-0000-0000000000f1', 'f1@teste.local');
select pg_temp.novo_usuario('00000000-0000-0000-0000-0000000000f2', 'f2@teste.local');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000f2","role":"authenticated"}', true);
select set_config('t.org2', public.criar_organizacao('Fisio Dois', 'clinica', null, null, null)::text, true);
insert into public.pacientes (id, org_id, nome, consentimento_em)
values ('10000000-0000-0000-0000-0000000000c2', current_setting('t.org2')::uuid, 'Paciente do Dois', now());
insert into public.questionarios_enviados (org_id, paciente_id, escala_id, expira_em)
values (current_setting('t.org2')::uuid,
        '10000000-0000-0000-0000-0000000000c2', 'end_dor', now() + interval '7 days');
select set_config('t.q2', (select id::text from public.questionarios_enviados), true);

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000f1","role":"authenticated"}', true);
select set_config('t.org1', public.criar_organizacao('Fisio Um', 'domiciliar', null, null, null)::text, true);
insert into public.pacientes (id, org_id, nome, consentimento_em)
values ('10000000-0000-0000-0000-0000000000c1', current_setting('t.org1')::uuid, 'Lourdes', now());

-- Avaliação é gravada só pelo servidor (service role); aqui simulamos como dono do banco.
reset role;
insert into public.avaliacoes (id, org_id, paciente_id, escala_id, respostas, total, maximo, origem)
values ('60000000-0000-0000-0000-0000000000c1', current_setting('t.org1')::uuid,
        '10000000-0000-0000-0000-0000000000c1', 'end_dor', '{"intensidade":6}', 6, 10, 'paciente');
set local role authenticated;

select is((select count(*)::int from public.avaliacoes), 1, 'o membro lê as avaliações da própria organização');
select throws_ok(
  format($$insert into public.avaliacoes (org_id, paciente_id, escala_id, respostas, total, maximo, origem)
           values (%L, '10000000-0000-0000-0000-0000000000c1', 'end_dor', '{}', 99, 10, 'profissional')$$, current_setting('t.org1')),
  '42501', null, 'o cliente não grava avaliação (o escore vem do servidor)');
select throws_ok($$update public.avaliacoes set total = 0$$, '42501', null, 'o cliente não altera avaliação');
select throws_ok($$delete from public.avaliacoes$$, '42501', null, 'o cliente não apaga avaliação');

select lives_ok(
  format($$insert into public.questionarios_enviados (org_id, paciente_id, escala_id, expira_em)
           values (%L, '10000000-0000-0000-0000-0000000000c1', 'end_dor', now() + interval '7 days')$$, current_setting('t.org1')),
  'o membro cria questionário para paciente da própria organização');
select throws_ok(
  format($$insert into public.questionarios_enviados (org_id, paciente_id, escala_id, expira_em)
           values (%L, '10000000-0000-0000-0000-0000000000c2', 'end_dor', now() + interval '7 days')$$, current_setting('t.org1')),
  '42501', null, 'questionário não aceita paciente de outra organização');
select set_config('t.q1', (select id::text from public.questionarios_enviados where org_id = current_setting('t.org1')::uuid), true);
select lives_ok(
  format($$insert into public.links_publicos (token_hash, org_id, tipo, alvo_id, expira_em)
           values ('h-q-1', %L, 'q', %L, now() + interval '7 days')$$, current_setting('t.org1'), current_setting('t.q1')),
  'link tipo q para questionário da própria organização');
select throws_ok(
  format($$insert into public.links_publicos (token_hash, org_id, tipo, alvo_id, expira_em)
           values ('h-q-2', %L, 'q', %L, now() + interval '7 days')$$, current_setting('t.org1'), current_setting('t.q2')),
  '42501', null, 'link tipo q não aponta para questionário de outra organização');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000f2","role":"authenticated"}', true);
select is(
  (select (select count(*) from public.avaliacoes where org_id = current_setting('t.org1')::uuid)
        + (select count(*) from public.questionarios_enviados where org_id = current_setting('t.org1')::uuid))::int,
  0, 'o outro usuário não enxerga avaliações nem questionários da primeira organização');

reset role;
set local role anon;
select throws_ok($$select count(*) from public.avaliacoes$$, '42501', null, 'anônimo não lê avaliações');

select * from finish();
rollback;
