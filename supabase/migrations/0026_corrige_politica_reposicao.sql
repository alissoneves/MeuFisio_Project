-- Correção da 0025: dentro da subconsulta, `reposicao_de` sem qualificação era a coluna da própria subconsulta
-- (alias `a`), e não a da linha inserida; toda reposição válida era recusada. Agora qualifica as duas colunas.
drop policy atendimentos_insert on public.atendimentos;
create policy atendimentos_insert on public.atendimentos for insert to authenticated
  with check (
    public.is_membro(org_id)
    and exists (select 1 from public.pacientes p where p.id = atendimentos.paciente_id and p.org_id = atendimentos.org_id)
    and (atendimentos.turma_id is null or exists (select 1 from public.turmas t where t.id = atendimentos.turma_id and t.org_id = atendimentos.org_id))
    and (atendimentos.reposicao_de is null or exists (select 1 from public.atendimentos a where a.id = atendimentos.reposicao_de and a.org_id = atendimentos.org_id))
    and (atendimentos.pacote_id is null or exists (select 1 from public.pacotes k where k.id = atendimentos.pacote_id and k.org_id = atendimentos.org_id))
  );
