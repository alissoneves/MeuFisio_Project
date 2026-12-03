begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

create function pg_temp.novo_usuario(p_id uuid, p_email text, p_meta jsonb default '{}') returns void
language sql as $f$
  insert into auth.users (id, aud, role, email, raw_user_meta_data)
  values (p_id, 'authenticated', 'authenticated', p_email, p_meta);
$f$;

select plan(30);

update public.config_app set valor = 'true'::jsonb where chave = 'cadastro_publico';
select pg_temp.novo_usuario('00000000-0000-0000-0000-0000000000e1', 'e1@teste.local');
select pg_temp.novo_usuario('00000000-0000-0000-0000-0000000000e2', 'e2@teste.local');

-- Usuário 2: organização, paciente, atendimento e pacote (para os testes entre organizações).
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000e2","role":"authenticated"}', true);
select set_config('t.org2', public.criar_organizacao('Fisio Dois', 'clinica', null, null, null)::text, true);
insert into public.pacientes (id, org_id, nome, consentimento_em)
values ('10000000-0000-0000-0000-0000000000b2', current_setting('t.org2')::uuid, 'Paciente do Dois', now());
insert into public.atendimentos (id, org_id, paciente_id, inicio)
values ('20000000-0000-0000-0000-0000000000a9', current_setting('t.org2')::uuid,
        '10000000-0000-0000-0000-0000000000b2', '2026-12-01 10:00-03');
insert into public.pacotes (id, org_id, paciente_id, nome, sessoes_total, valor)
values ('40000000-0000-0000-0000-0000000000d2', current_setting('t.org2')::uuid,
        '10000000-0000-0000-0000-0000000000b2', 'Pacote do Dois', 5, 500);
select set_config('t.cat2', (select id::text from public.categorias where org_id = current_setting('t.org2')::uuid limit 1), true);

-- Usuário 1: organização, paciente e cinco atendimentos.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000e1","role":"authenticated"}', true);
select set_config('t.org1', public.criar_organizacao('Fisio Um', 'domiciliar', null, null, null)::text, true);
insert into public.pacientes (id, org_id, nome, consentimento_em)
values ('10000000-0000-0000-0000-0000000000b1', current_setting('t.org1')::uuid, 'Lourdes Pereira', now());
insert into public.atendimentos (id, org_id, paciente_id, inicio, valor) values
  ('20000000-0000-0000-0000-0000000000a1', current_setting('t.org1')::uuid, '10000000-0000-0000-0000-0000000000b1', '2026-12-01 09:00-03', 120),
  ('20000000-0000-0000-0000-0000000000a3', current_setting('t.org1')::uuid, '10000000-0000-0000-0000-0000000000b1', '2026-12-02 09:00-03', null),
  ('20000000-0000-0000-0000-0000000000a4', current_setting('t.org1')::uuid, '10000000-0000-0000-0000-0000000000b1', '2026-12-03 09:00-03', 100),
  ('20000000-0000-0000-0000-0000000000a5', current_setting('t.org1')::uuid, '10000000-0000-0000-0000-0000000000b1', '2026-12-04 09:00-03', 100);
select set_config('t.cat1', (select id::text from public.categorias where org_id = current_setting('t.org1')::uuid and nome = 'Atendimentos'), true);

select is((select count(*)::int from public.categorias where org_id = current_setting('t.org1')::uuid), 8,
  'a organização nasce com as oito categorias padrão');

select lives_ok(
  $$insert into public.lancamentos (org_id, tipo, categoria_id, descricao, valor, vencimento, pago_em, forma)
    values (current_setting('t.org1')::uuid, 'despesa', current_setting('t.cat1')::uuid, 'Gasolina', 85.50, '2026-12-01', '2026-12-01', 'pix')$$,
  'membro lança uma despesa');

select lives_ok(
  $$insert into public.lancamentos (org_id, tipo, descricao, valor, vencimento)
    values (current_setting('t.org1')::uuid, 'receita', 'Avaliação avulsa', 150, '2026-12-05')$$,
  'membro lança uma receita');

select throws_ok(
  $$insert into public.lancamentos (org_id, tipo, descricao, valor, vencimento)
    values (current_setting('t.org1')::uuid, 'receita', 'Zero', 0, '2026-12-05')$$,
  '23514', null, 'valor zero é recusado');

select throws_ok(
  $$insert into public.lancamentos (org_id, tipo, descricao, valor, vencimento)
    values (current_setting('t.org1')::uuid, 'receita', 'Negativo', -5, '2026-12-05')$$,
  '23514', null, 'valor negativo é recusado');

select throws_ok(
  $$insert into public.lancamentos (org_id, tipo, descricao, valor, vencimento, pago_em, forma)
    values (current_setting('t.org1')::uuid, 'receita', 'Forma ruim', 10, '2026-12-05', '2026-12-05', 'bitcoin')$$,
  '23514', null, 'forma de pagamento inválida é recusada');

select throws_ok(
  $$insert into public.lancamentos (org_id, tipo, categoria_id, descricao, valor, vencimento)
    values (current_setting('t.org1')::uuid, 'receita', current_setting('t.cat2')::uuid, 'x', 10, '2026-12-05')$$,
  '42501', null, 'categoria de outra organização é recusada');

select throws_ok(
  $$insert into public.lancamentos (org_id, tipo, paciente_id, descricao, valor, vencimento)
    values (current_setting('t.org1')::uuid, 'receita', '10000000-0000-0000-0000-0000000000b2', 'x', 10, '2026-12-05')$$,
  '42501', null, 'paciente de outra organização é recusado');

select throws_ok(
  $$insert into public.lancamentos (org_id, tipo, atendimento_id, descricao, valor, vencimento)
    values (current_setting('t.org1')::uuid, 'receita', '20000000-0000-0000-0000-0000000000a9', 'x', 10, '2026-12-05')$$,
  '42501', null, 'atendimento de outra organização é recusado');

select throws_ok(
  $$delete from public.lancamentos$$, '42501', null, 'lançamento não é apagado');

select throws_ok(
  $$update public.lancamentos set org_id = current_setting('t.org2')::uuid$$, '42501', null, 'org_id do lançamento não é alterável');

select throws_ok(
  $$insert into public.lancamentos (org_id, tipo, pacote_id, descricao, valor, vencimento)
    values (current_setting('t.org1')::uuid, 'receita', '40000000-0000-0000-0000-0000000000d2', 'x', 10, '2026-12-05')$$,
  '42501', null, 'pacote de outra organização é recusado');

-- Realizado com valor e sem pacote: cria a receber.
select lives_ok(
  $$update public.atendimentos set status = 'realizado' where id = '20000000-0000-0000-0000-0000000000a1'$$,
  'marcar a sessão com valor como realizada');

select ok(
  (select l.tipo = 'receita' and l.valor = 120 and l.pago_em is null and l.paciente_id = '10000000-0000-0000-0000-0000000000b1'
          and l.vencimento = (now() at time zone 'America/Sao_Paulo')::date and c.nome = 'Atendimentos'
     from public.lancamentos l join public.categorias c on c.id = l.categoria_id
    where l.atendimento_id = '20000000-0000-0000-0000-0000000000a1'),
  'a sessão realizada gera a receber do valor, vencendo hoje, na categoria Atendimentos');

select lives_ok(
  $$update public.atendimentos set status = 'agendado' where id = '20000000-0000-0000-0000-0000000000a1';
    update public.atendimentos set status = 'realizado' where id = '20000000-0000-0000-0000-0000000000a1'$$,
  'marcar realizado de novo');

select is(
  (select count(*)::int from public.lancamentos where atendimento_id = '20000000-0000-0000-0000-0000000000a1'), 1,
  'marcar realizado de novo não duplica o lançamento');

select lives_ok(
  $$update public.atendimentos set status = 'realizado' where id = '20000000-0000-0000-0000-0000000000a3'$$,
  'marcar realizada uma sessão sem valor');

select is(
  (select count(*)::int from public.lancamentos where atendimento_id = '20000000-0000-0000-0000-0000000000a3'), 0,
  'sessão sem valor não gera lançamento');

-- Pacotes: o mais antigo com saldo é consumido.
select lives_ok(
  $$insert into public.pacotes (id, org_id, paciente_id, nome, sessoes_total, valor, criado_em) values
    ('40000000-0000-0000-0000-0000000000d1', current_setting('t.org1')::uuid, '10000000-0000-0000-0000-0000000000b1', 'Pacote antigo', 3, 300, '2026-01-01'),
    ('40000000-0000-0000-0000-0000000000d3', current_setting('t.org1')::uuid, '10000000-0000-0000-0000-0000000000b1', 'Pacote novo', 3, 300, '2026-02-01')$$,
  'membro cria pacotes');

select lives_ok(
  $$update public.atendimentos set status = 'realizado' where id = '20000000-0000-0000-0000-0000000000a4'$$,
  'marcar realizada uma sessão de quem tem pacote');

select ok(
  (select a.pacote_id = '40000000-0000-0000-0000-0000000000d1'
          and (select sessoes_usadas from public.pacotes where id = '40000000-0000-0000-0000-0000000000d1') = 1
          and (select sessoes_usadas from public.pacotes where id = '40000000-0000-0000-0000-0000000000d3') = 0
     from public.atendimentos a where a.id = '20000000-0000-0000-0000-0000000000a4'),
  'a sessão baixa 1 do pacote mais antigo e guarda o vínculo');

select is(
  (select count(*)::int from public.lancamentos where atendimento_id = '20000000-0000-0000-0000-0000000000a4'), 0,
  'sessão paga por pacote não gera a receber');

-- Sem pacote utilizável (inativos ou sem saldo): volta a gerar a receber.
select lives_ok(
  $$update public.pacotes set ativo = false where id in ('40000000-0000-0000-0000-0000000000d1', '40000000-0000-0000-0000-0000000000d3')$$,
  'membro desativa os pacotes');

select lives_ok(
  $$insert into public.pacotes (org_id, paciente_id, nome, sessoes_total, sessoes_usadas, valor)
    values (current_setting('t.org1')::uuid, '10000000-0000-0000-0000-0000000000b1', 'Pacote esgotado', 1, 1, 100)$$,
  'membro cria um pacote já esgotado');

select lives_ok(
  $$update public.atendimentos set status = 'realizado' where id = '20000000-0000-0000-0000-0000000000a5'$$,
  'marcar realizada uma sessão sem pacote utilizável');

select ok(
  (select exists (select 1 from public.lancamentos where atendimento_id = '20000000-0000-0000-0000-0000000000a5' and valor = 100)
          and (select pacote_id is null from public.atendimentos where id = '20000000-0000-0000-0000-0000000000a5')
          and (select sessoes_usadas from public.pacotes where nome = 'Pacote esgotado') = 1),
  'pacote inativo ou esgotado não baixa e a sessão gera a receber');

-- Avaliação (e aula) não consomem pacote: com valor, geram a receber.
insert into public.pacotes (id, org_id, paciente_id, nome, sessoes_total, valor)
values ('40000000-0000-0000-0000-0000000000d9', current_setting('t.org1')::uuid,
        '10000000-0000-0000-0000-0000000000b1', 'Pacote da avaliação', 5, 500);
insert into public.atendimentos (id, org_id, paciente_id, inicio, valor, tipo)
values ('20000000-0000-0000-0000-0000000000a8', current_setting('t.org1')::uuid,
        '10000000-0000-0000-0000-0000000000b1', '2026-12-05 09:00-03', 150, 'avaliacao');
update public.atendimentos set status = 'realizado' where id = '20000000-0000-0000-0000-0000000000a8';
select ok(
  (select exists (select 1 from public.lancamentos where atendimento_id = '20000000-0000-0000-0000-0000000000a8' and valor = 150)
          and (select sessoes_usadas from public.pacotes where id = '40000000-0000-0000-0000-0000000000d9') = 0),
  'avaliação não baixa pacote e gera a receber');

select throws_ok(
  $$delete from public.pacotes$$, '42501', null, 'pacote não é apagado');

-- Usuário 2 não enxerga nada do usuário 1.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000e2","role":"authenticated"}', true);

select is(
  (select (select count(*) from public.lancamentos where org_id = current_setting('t.org1')::uuid)
        + (select count(*) from public.pacotes where org_id = current_setting('t.org1')::uuid)
        + (select count(*) from public.categorias where org_id = current_setting('t.org1')::uuid))::int,
  0, 'usuário 2 não enxerga lançamentos, pacotes nem categorias do usuário 1');

-- Anônimo não acessa nada.
reset role;
set local role anon;
select throws_ok($$select count(*) from public.lancamentos$$, '42501', null, 'anônimo não lê lançamentos');

select * from finish();
rollback;
