-- Papel do usuário atual (security definer evita recursão de RLS em perfis).
create function public.papel_atual() returns text
language sql stable security definer
set search_path = public
as $$
  select papel from public.perfis where id = auth.uid();
$$;
revoke all on function public.papel_atual() from public, anon;
grant execute on function public.papel_atual() to authenticated;

alter table public.perfis enable row level security;
alter table public.config_app enable row level security;
alter table public.convites enable row level security;
alter table public.liberacoes enable row level security;
alter table public.revisoes enable row level security;
alter table public.sugestoes enable row level security;
alter table public.videos enable row level security;
alter table public.casos enable row level security;

-- perfis: cada um lê o próprio; só nome e aceite de termos são editáveis.
create policy perfis_select on public.perfis for select to authenticated
  using (id = auth.uid());
create policy perfis_update on public.perfis for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());
revoke update on public.perfis from authenticated;
grant update (nome_exibicao, termos_aceitos_em) on public.perfis to authenticated;

-- casos: somente o dono.
create policy casos_select on public.casos for select to authenticated using (usuario_id = auth.uid());
create policy casos_insert on public.casos for insert to authenticated with check (usuario_id = auth.uid());
create policy casos_update on public.casos for update to authenticated
  using (usuario_id = auth.uid()) with check (usuario_id = auth.uid());
create policy casos_delete on public.casos for delete to authenticated using (usuario_id = auth.uid());

-- revisoes e videos: leitura autenticada; escrita revisor/admin.
create policy revisoes_select on public.revisoes for select to authenticated using (true);
create policy revisoes_escrita on public.revisoes for all to authenticated
  using (public.papel_atual() in ('revisor', 'admin'))
  with check (public.papel_atual() in ('revisor', 'admin'));

create policy videos_select on public.videos for select to authenticated using (true);
create policy videos_escrita on public.videos for all to authenticated
  using (public.papel_atual() in ('revisor', 'admin'))
  with check (public.papel_atual() in ('revisor', 'admin'));

-- liberacoes e config_app: leitura autenticada; escrita admin.
create policy liberacoes_select on public.liberacoes for select to authenticated using (true);
create policy liberacoes_escrita on public.liberacoes for all to authenticated
  using (public.papel_atual() = 'admin') with check (public.papel_atual() = 'admin');

create policy config_app_select on public.config_app for select to authenticated using (true);
create policy config_app_escrita on public.config_app for all to authenticated
  using (public.papel_atual() = 'admin') with check (public.papel_atual() = 'admin');

-- sugestoes: insert revisor/admin (como autor); select admin ou autor.
create policy sugestoes_insert on public.sugestoes for insert to authenticated
  with check (public.papel_atual() in ('revisor', 'admin') and autor = auth.uid());
create policy sugestoes_select on public.sugestoes for select to authenticated
  using (public.papel_atual() = 'admin' or autor = auth.uid());

-- convites: sem policies para authenticated/anon; acesso só via service role (admin no servidor).
