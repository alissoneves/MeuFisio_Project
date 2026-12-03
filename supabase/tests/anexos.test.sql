begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

create function pg_temp.novo_usuario(p_id uuid, p_email text, p_meta jsonb default '{}') returns void
language sql as $f$
  insert into auth.users (id, aud, role, email, raw_user_meta_data)
  values (p_id, 'authenticated', 'authenticated', p_email, p_meta);
$f$;

select plan(8);

update public.config_app set valor = 'true'::jsonb where chave = 'cadastro_publico';
select pg_temp.novo_usuario('00000000-0000-0000-0000-0000000000b1', 'g1@teste.local');
select pg_temp.novo_usuario('00000000-0000-0000-0000-0000000000b2', 'g2@teste.local');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b2","role":"authenticated"}', true);
select set_config('t.org2', public.criar_organizacao('Fisio Dois', 'clinica', null, null, null)::text, true);
insert into public.pacientes (id, org_id, nome, consentimento_em)
values ('10000000-0000-0000-0000-0000000000e2', current_setting('t.org2')::uuid, 'Paciente do Dois', now());

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated"}', true);
select set_config('t.org1', public.criar_organizacao('Fisio Um', 'domiciliar', null, null, null)::text, true);
insert into public.pacientes (id, org_id, nome, consentimento_em)
values ('10000000-0000-0000-0000-0000000000e1', current_setting('t.org1')::uuid, 'Lourdes', now());

-- O servidor (service role) grava o anexo; aqui simulamos como dono do banco.
reset role;
insert into public.anexos (id, org_id, paciente_id, nome, tipo, tamanho, caminho)
values ('80000000-0000-0000-0000-0000000000e1', current_setting('t.org1')::uuid,
        '10000000-0000-0000-0000-0000000000e1', 'exame.pdf', 'application/pdf', 1000, 'org1/pac1/80000000-exame.pdf');
set local role authenticated;

select is((select count(*)::int from public.anexos), 1, 'o membro lê os anexos da própria organização');
select throws_ok(
  format($$insert into public.anexos (org_id, paciente_id, nome, tipo, tamanho, caminho)
           values (%L, '10000000-0000-0000-0000-0000000000e1', 'x.pdf', 'application/pdf', 10, 'x/y/z.pdf')$$, current_setting('t.org1')),
  '42501', null, 'o cliente não grava anexo (só o servidor)');
select throws_ok($$update public.anexos set nome = 'outro.pdf'$$, '42501', null, 'o cliente não altera anexo');
select throws_ok($$delete from public.anexos$$, '42501', null, 'o cliente não apaga anexo');

reset role;
select throws_ok(
  format($$insert into public.anexos (org_id, paciente_id, nome, tipo, tamanho, caminho)
           values (%L, '10000000-0000-0000-0000-0000000000e1', 'x.exe', 'application/x-msdownload', 10, 'x/y/w.exe')$$, current_setting('t.org1')),
  '23514', null, 'o banco só aceita foto e PDF');
select throws_ok(
  format($$insert into public.anexos (org_id, paciente_id, nome, tipo, tamanho, caminho)
           values (%L, '10000000-0000-0000-0000-0000000000e1', 'g.pdf', 'application/pdf', 10485761, 'x/y/g.pdf')$$, current_setting('t.org1')),
  '23514', null, 'o banco recusa arquivo acima de 10 MB');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b2","role":"authenticated"}', true);
select is((select count(*)::int from public.anexos where org_id = current_setting('t.org1')::uuid), 0,
  'o outro usuário não enxerga anexos da primeira organização');

reset role;
set local role anon;
select throws_ok($$select count(*) from public.anexos$$, '42501', null, 'anônimo não lê anexos');

select * from finish();
rollback;
