begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

create function pg_temp.novo_usuario(p_id uuid, p_email text, p_meta jsonb default '{}') returns void
language sql as $f$
  insert into auth.users (id, aud, role, email, raw_user_meta_data)
  values (p_id, 'authenticated', 'authenticated', p_email, p_meta);
$f$;

create function pg_temp.tentar_alterar_atendimento() returns int
language sql as $f$
  with u as (update public.atendimentos set observacoes = 'invadido' where id = '20000000-0000-0000-0000-0000000000a1' returning 1)
  select count(*)::int from u;
$f$;

select plan(22);

update public.config_app set valor = 'true'::jsonb where chave = 'cadastro_publico';
select pg_temp.novo_usuario('00000000-0000-0000-0000-0000000000e1', 'e1@teste.local');
select pg_temp.novo_usuario('00000000-0000-0000-0000-0000000000e2', 'e2@teste.local');

-- Usuário 2: cria a organização e um paciente (para o teste de paciente de outra organização).
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000e2","role":"authenticated"}', true);
select set_config('t.org2', public.criar_organizacao('Fisio Dois', 'clinica', null, null, null)::text, true);
insert into public.pacientes (id, org_id, nome, consentimento_em)
values ('10000000-0000-0000-0000-0000000000b2', current_setting('t.org2')::uuid, 'Paciente do Dois', now());

-- Usuário 1: organização, paciente e atendimento.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000e1","role":"authenticated"}', true);
select set_config('t.org1', public.criar_organizacao('Fisio Um', 'domiciliar', null, null, null)::text, true);
insert into public.pacientes (id, org_id, nome, consentimento_em)
values ('10000000-0000-0000-0000-0000000000b1', current_setting('t.org1')::uuid, 'Lourdes Pereira', now());

select lives_ok(
  $$insert into public.atendimentos (id, org_id, paciente_id, inicio, duracao_min, tipo, local)
    values ('20000000-0000-0000-0000-0000000000a1', current_setting('t.org1')::uuid,
            '10000000-0000-0000-0000-0000000000b1', '2026-12-01 09:30-03', 50, 'sessao', 'domicilio')$$,
  'membro agenda atendimento para paciente da própria organização');

select throws_ok(
  $$insert into public.atendimentos (org_id, paciente_id, inicio, duracao_min, tipo, local)
    values (current_setting('t.org1')::uuid, '10000000-0000-0000-0000-0000000000b2', '2026-12-01 10:30-03', 50, 'sessao', 'domicilio')$$,
  '42501', null, 'paciente de outra organização é recusado');

select throws_ok(
  $$insert into public.atendimentos (org_id, paciente_id, inicio, duracao_min, tipo, local, status)
    values (current_setting('t.org1')::uuid, '10000000-0000-0000-0000-0000000000b1', '2026-12-01 11:30-03', 50, 'sessao', 'domicilio', 'finalizado')$$,
  '23514', null, 'status fora da lista é recusado');

select throws_ok(
  $$insert into public.atendimentos (org_id, paciente_id, inicio, duracao_min, tipo, local)
    values (current_setting('t.org1')::uuid, '10000000-0000-0000-0000-0000000000b1', '2026-12-01 12:30-03', 0, 'sessao', 'domicilio')$$,
  '23514', null, 'duração zero é recusada');

select lives_ok(
  $$update public.atendimentos set status = 'confirmado' where id = '20000000-0000-0000-0000-0000000000a1'$$,
  'membro muda o status');

select throws_ok(
  $$update public.atendimentos set org_id = org_id where id = '20000000-0000-0000-0000-0000000000a1'$$,
  '42501', null, 'org_id não é editável');

select throws_ok(
  $$update public.atendimentos set criado_em = now() where id = '20000000-0000-0000-0000-0000000000a1'$$,
  '42501', null, 'criado_em não é editável');

select throws_ok(
  $$delete from public.atendimentos where id = '20000000-0000-0000-0000-0000000000a1'$$,
  '42501', null, 'atendimentos não são apagados');

select lives_ok(
  $$insert into public.modelos_mensagem (org_id, tipo, texto)
    values (current_setting('t.org1')::uuid, 'lembrete', 'Oi {primeiro_nome}!')
    on conflict (org_id, tipo) do update set texto = excluded.texto$$,
  'membro grava o modelo de mensagem');

select throws_ok(
  $$insert into public.modelos_mensagem (org_id, tipo, texto) values (current_setting('t.org1')::uuid, 'cobranca', '')$$,
  '23514', null, 'modelo vazio é recusado');

select lives_ok(
  $$insert into public.mensagens_enviadas (org_id, paciente_id, atendimento_id, tipo)
    values (current_setting('t.org1')::uuid, '10000000-0000-0000-0000-0000000000b1', '20000000-0000-0000-0000-0000000000a1', 'lembrete')$$,
  'membro registra a mensagem enviada');

select throws_ok(
  $$update public.mensagens_enviadas set tipo = 'cobranca'$$,
  '42501', null, 'mensagem enviada não é editável');

select lives_ok(
  $$insert into public.links_publicos (token_hash, org_id, tipo, alvo_id, expira_em)
    values (repeat('a', 64), current_setting('t.org1')::uuid, 'c', '20000000-0000-0000-0000-0000000000a1', now() + interval '2 days')$$,
  'membro cria o link público do próprio atendimento');

-- Usuário 2 não enxerga nem altera nada do usuário 1.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000e2","role":"authenticated"}', true);

select is((select count(*)::int from public.atendimentos), 0, 'usuário 2 não enxerga atendimentos do usuário 1');

select is(pg_temp.tentar_alterar_atendimento(), 0, 'usuário 2 não altera atendimento do usuário 1');

select is((select count(*)::int from public.modelos_mensagem), 0, 'usuário 2 não enxerga modelos do usuário 1');

select throws_ok(
  $$insert into public.links_publicos (token_hash, org_id, tipo, alvo_id, expira_em)
    values (repeat('b', 64), current_setting('t.org2')::uuid, 'c', '20000000-0000-0000-0000-0000000000a1', now() + interval '2 days')$$,
  '42501', null, 'usuário 2 não cria link para atendimento de outra organização');

-- A mensagem registrada só aponta para paciente e atendimento da própria organização.
select throws_ok(
  $$insert into public.mensagens_enviadas (org_id, paciente_id, tipo)
    values (current_setting('t.org2')::uuid, '10000000-0000-0000-0000-0000000000b1', 'lembrete')$$,
  '42501', null, 'usuário 2 não registra mensagem para paciente de outra organização');

select throws_ok(
  $$insert into public.mensagens_enviadas (org_id, paciente_id, atendimento_id, tipo)
    values (current_setting('t.org2')::uuid, '10000000-0000-0000-0000-0000000000b2', '20000000-0000-0000-0000-0000000000a1', 'lembrete')$$,
  '42501', null, 'usuário 2 não registra mensagem para atendimento de outra organização');

select lives_ok(
  $$insert into public.mensagens_enviadas (org_id, paciente_id, tipo)
    values (current_setting('t.org2')::uuid, '10000000-0000-0000-0000-0000000000b2', 'lembrete')$$,
  'usuário 2 registra mensagem para o próprio paciente');

-- Anônimo não acessa nada.
reset role;
set local role anon;

select throws_ok($$select count(*) from public.atendimentos$$, '42501', null, 'anônimo não lê atendimentos');
select throws_ok($$select count(*) from public.links_publicos$$, '42501', null, 'anônimo não lê links públicos');

select * from finish();
rollback;
