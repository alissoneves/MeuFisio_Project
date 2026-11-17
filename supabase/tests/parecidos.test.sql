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
select pg_temp.novo_usuario('00000000-0000-0000-0000-0000000000a2', 'pa@teste.local');
select pg_temp.novo_usuario('00000000-0000-0000-0000-0000000000b2', 'pb@teste.local');

set local role authenticated;

-- Usuário A.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a2","role":"authenticated"}', true);
insert into public.casos (id, usuario_id, estado, versao_conteudo, queixa, regiao_id, principal_id, hipotese_final) values
  -- mesma região + mesma hipótese principal
  ('30000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000a2',
   '{"testes":{"neer":"positivo"}}', 'v1', 'dor ao levantar o braço', 'ombro', 'tendinopatia', 'Tendinopatia do supraespinal'),
  -- mesma região + texto bem parecido, outra hipótese
  ('30000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-0000000000a2',
   '{}', 'v1', 'dor no ombro ao levantar o braço à noite', 'ombro', 'capsulite', null),
  -- só texto parecido (outra região, outra hipótese): abaixo do limiar
  ('30000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-0000000000a2',
   '{}', 'v1', 'dor no ombro ao levantar o braço à noite', 'joelho', 'menisco', null),
  -- igual ao primeiro, mas é o caso excluído (o próprio caso aberto)
  ('30000000-0000-0000-0000-000000000004', '00000000-0000-0000-0000-0000000000a2',
   '{}', 'v1', 'dor no ombro ao levantar o braço à noite', 'ombro', 'tendinopatia', null),
  -- só mesma região (0.5), sem texto em comum
  ('30000000-0000-0000-0000-000000000005', '00000000-0000-0000-0000-0000000000a2',
   '{}', 'v1', 'rigidez', 'ombro', 'bursite', null);

-- Usuário B: caso idêntico ao melhor de A.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b2","role":"authenticated"}', true);
insert into public.casos (id, usuario_id, estado, versao_conteudo, queixa, regiao_id, principal_id, hipotese_final) values
  ('40000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000b2',
   '{"testes":{"neer":"positivo"}}', 'v1', 'dor no ombro ao levantar o braço à noite', 'ombro', 'tendinopatia', 'Tendinopatia do supraespinal');

-- Consultas como A.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a2","role":"authenticated"}', true);

select is(
  (select array_agg(id order by pontuacao desc) from public.casos_parecidos(
     'dor no ombro ao levantar o braço à noite', 'ombro', 'tendinopatia',
     '30000000-0000-0000-0000-000000000004', 10)),
  array['30000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000002',
        '30000000-0000-0000-0000-000000000005']::uuid[],
  'mesma região e mesma hipótese vem antes de caso só com região e texto parecidos');

select is(
  (select array_agg(id) from public.casos_parecidos(
     'dor no ombro ao levantar o braço à noite', 'ombro', 'tendinopatia',
     '30000000-0000-0000-0000-000000000004', 10)),
  (select array_agg(id order by pontuacao desc) from public.casos_parecidos(
     'dor no ombro ao levantar o braço à noite', 'ombro', 'tendinopatia',
     '30000000-0000-0000-0000-000000000004', 10)),
  'resultado já vem ordenado por pontuação decrescente');

select ok(
  not exists (select 1 from public.casos_parecidos('dor no ombro ao levantar o braço à noite', 'ombro', 'tendinopatia', null, 10)
              where id = '30000000-0000-0000-0000-000000000003'),
  'caso só com texto parecido (abaixo do limiar) não aparece');

select ok(
  not exists (select 1 from public.casos_parecidos('dor no ombro ao levantar o braço à noite', 'ombro', 'tendinopatia', null, 10)
              where id = '40000000-0000-0000-0000-000000000001'),
  'caso de outro usuário nunca aparece');

select ok(
  (select bool_and(pontuacao >= 0.35 and pontuacao <= 1)
     from public.casos_parecidos('dor no ombro ao levantar o braço à noite', 'ombro', 'tendinopatia', null, 10)),
  'pontuação entre o limiar 0.35 e 1');

select is(
  (select count(*)::int from public.casos_parecidos('dor no ombro ao levantar o braço à noite', 'ombro', 'tendinopatia', null)),
  3,
  'limite padrão de 3 casos (4 passam do limiar)');

select is(
  (select count(*)::int from public.casos_parecidos('dor no ombro ao levantar o braço à noite', null, null, null, 10)),
  0,
  'sem região nem hipótese, só texto nunca passa do limiar');

-- buscar_casos: queixa (texto em português), hipótese final e testes do estado.
select is(
  (select array_agg(id order by id) from public.buscar_casos('noite', '{}')),
  array['30000000-0000-0000-0000-000000000002', '30000000-0000-0000-0000-000000000003',
        '30000000-0000-0000-0000-000000000004']::uuid[],
  'buscar_casos acha pela queixa e não traz casos de outro usuário');

select is(
  (select array_agg(id) from public.buscar_casos('supraespinal', '{}')),
  array['30000000-0000-0000-0000-000000000001']::uuid[],
  'buscar_casos acha pela hipótese final');

select is(
  (select array_agg(id) from public.buscar_casos('Neer', array['neer'])),
  array['30000000-0000-0000-0000-000000000001']::uuid[],
  'buscar_casos acha pelos testes registrados no estado');

-- Como B: só o próprio caso.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b2","role":"authenticated"}', true);
select is(
  (select array_agg(id) from public.casos_parecidos('dor no ombro ao levantar o braço à noite', 'ombro', 'tendinopatia', null, 10)),
  array['40000000-0000-0000-0000-000000000001']::uuid[],
  'B vê só os próprios casos parecidos');

select * from finish();
rollback;
