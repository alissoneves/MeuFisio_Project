-- Caso parecido (spec 5.4): só casos do próprio usuário, ponderando mesma
-- região, mesma hipótese principal e semelhança textual da queixa.
-- ts_rank com normalização 32 (rank/(rank+1)) fica em [0,1), então pontuacao ≤ 1.
create function public.casos_parecidos(
  p_texto text,
  p_regiao text,
  p_principal text,
  p_excluir uuid,
  p_limite int default 3
) returns table (
  id uuid,
  numero int,
  queixa text,
  hipotese_final text,
  status text,
  regiao_id text,
  lado text,
  criado_em timestamptz,
  pontuacao real
)
language sql
stable
security invoker
set search_path = public
as $$
  select s.id, s.numero, s.queixa, s.hipotese_final, s.status, s.regiao_id, s.lado, s.criado_em, s.pontuacao
  from (
    select c.id, c.numero, c.queixa, c.hipotese_final, c.status, c.regiao_id, c.lado, c.criado_em,
      (0.5 * coalesce((c.regiao_id = p_regiao)::int, 0)
       + 0.3 * coalesce((c.principal_id = p_principal)::int, 0)
       + 0.2 * coalesce(ts_rank(c.queixa_tsv, plainto_tsquery('portuguese', coalesce(p_texto, '')), 32), 0)
      )::real as pontuacao
    from public.casos c
    where c.usuario_id = auth.uid()
      and (p_excluir is null or c.id <> p_excluir)
  ) s
  where s.pontuacao >= 0.35
  order by s.pontuacao desc, s.criado_em desc
  limit greatest(coalesce(p_limite, 3), 0);
$$;

-- Busca de Meus casos: queixa (texto em português), hipótese final e testes
-- registrados no estado (`p_testes` = ids cujo nome casou com o texto, resolvidos
-- pelo app a partir do pacote de conteúdo).
create function public.buscar_casos(p_texto text, p_testes text[] default '{}')
returns setof public.casos
language sql
stable
security invoker
set search_path = public
as $$
  select c.*
  from public.casos c
  where c.usuario_id = auth.uid()
    and (
      c.queixa_tsv @@ plainto_tsquery('portuguese', coalesce(p_texto, ''))
      or to_tsvector('portuguese', coalesce(c.hipotese_final, '')) @@ plainto_tsquery('portuguese', coalesce(p_texto, ''))
      or (
        coalesce(cardinality(p_testes), 0) > 0
        and jsonb_typeof(c.estado -> 'testes') = 'object'
        and (c.estado -> 'testes') ?| p_testes
      )
    )
  order by c.atualizado_em desc;
$$;

revoke execute on function public.casos_parecidos(text, text, text, uuid, int) from public, anon;
grant execute on function public.casos_parecidos(text, text, text, uuid, int) to authenticated;
revoke execute on function public.buscar_casos(text, text[]) from public, anon;
grant execute on function public.buscar_casos(text, text[]) to authenticated;
