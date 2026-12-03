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

-- Usuário 2: organização com paciente.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000f2","role":"authenticated"}', true);
select set_config('t.org2', public.criar_organizacao('Fisio Dois', 'clinica', null, null, null)::text, true);
insert into public.pacientes (id, org_id, nome, consentimento_em)
values ('10000000-0000-0000-0000-0000000000f2', current_setting('t.org2')::uuid, 'Paciente do Dois', now());

-- Usuário 1: organização, categoria, exercícios e paciente.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000f1","role":"authenticated"}', true);
select set_config('t.org1', public.criar_organizacao('Fisio Um', 'domiciliar', null, null, null)::text, true);
insert into public.pacientes (id, org_id, nome, consentimento_em)
values ('10000000-0000-0000-0000-0000000000f1', current_setting('t.org1')::uuid, 'Paciente do Um', now());
insert into public.categorias_exercicio (org_id, nome, termos)
values (current_setting('t.org1')::uuid, 'Neuro', 'exercícios neurológicos');

select lives_ok(
  $$ insert into public.exercicios (org_id, nome, youtube_id, categoria_id, canal, duracao_seg)
     select org_id, 'Equilíbrio', 'abcdefghijk', id, 'Canal X', 372 from public.categorias_exercicio where nome = 'Neuro' $$,
  'exercício sem região, objetivo e nível é aceito (vindo do YouTube)');

select throws_ok(
  $$ insert into public.exercicios (org_id, nome, youtube_id) values (current_setting('t.org1')::uuid, 'Repetido', 'abcdefghijk') $$,
  '23505', null, 'mesmo vídeo ativo duas vezes na organização é recusado');

select lives_ok(
  $$ update public.exercicios set ativo = false where nome = 'Equilíbrio';
     insert into public.exercicios (org_id, nome, youtube_id) values (current_setting('t.org1')::uuid, 'Novo', 'abcdefghijk') $$,
  'com o antigo inativo, o mesmo vídeo pode entrar de novo');

select throws_ok(
  $$ insert into public.categorias_exercicio (org_id, nome, termos) values (current_setting('t.org1')::uuid, 'neuro', 'x') $$,
  '23505', null, 'nome de categoria repetido (sem diferenciar maiúsculas) é recusado');

select lives_ok(
  $$ insert into public.exercicios_paciente (org_id, paciente_id, exercicio_id, observacao)
     select org_id, '10000000-0000-0000-0000-0000000000f1', id, 'com apoio' from public.exercicios where nome = 'Novo' $$,
  'liga um exercício ao paciente da própria organização');

select throws_ok(
  $$ insert into public.exercicios_paciente (org_id, paciente_id, exercicio_id)
     select org_id, '10000000-0000-0000-0000-0000000000f1', id from public.exercicios where nome = 'Novo' $$,
  '23505', null, 'o mesmo exercício não entra duas vezes na lista do paciente');

select throws_ok(
  $$ insert into public.exercicios_paciente (org_id, paciente_id, exercicio_id)
     select org_id, '10000000-0000-0000-0000-0000000000f2', id from public.exercicios where nome = 'Novo' $$,
  '42501', null, 'paciente de outra organização é recusado');

select throws_ok(
  $$ delete from public.categorias_exercicio where nome = 'Neuro' $$,
  '23503', null, 'categoria com exercício não pode ser excluída');

-- Usuário 2 não vê nada da organização 1.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000f2","role":"authenticated"}', true);
select is((select count(*)::int from public.categorias_exercicio), 0, 'outra organização não vê categorias');
select is((select count(*)::int from public.exercicios_paciente), 0, 'outra organização não vê a lista de exercícios do paciente');

select * from finish();
rollback;
