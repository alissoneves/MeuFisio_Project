-- Endurecimento depois da revisão final: auditoria nas tabelas de saúde que faltavam e regras de insert que
-- impediam o servidor de errar, mas deixavam uma chamada direta à API apontar para dados de outra organização
-- ou para paciente/ficha arquivados.

-- Auditoria (quem, o quê e quando; não guarda o conteúdo) nas demais tabelas com dados de saúde.
create trigger avaliacoes_auditar after insert or update or delete on public.avaliacoes
for each row execute function public.auditar();
create trigger questionarios_enviados_auditar after insert or update or delete on public.questionarios_enviados
for each row execute function public.auditar();
create trigger programas_auditar after insert or update or delete on public.programas
for each row execute function public.auditar();
create trigger programa_itens_auditar after insert or update or delete on public.programa_itens
for each row execute function public.auditar();
create trigger registros_execucao_auditar after insert or update or delete on public.registros_execucao
for each row execute function public.auditar();
create trigger exercicios_auditar after insert or update or delete on public.exercicios
for each row execute function public.auditar();

-- atendimentos: reposição e pacote precisam ser da mesma organização.
drop policy atendimentos_insert on public.atendimentos;
create policy atendimentos_insert on public.atendimentos for insert to authenticated
  with check (
    public.is_membro(org_id)
    and exists (select 1 from public.pacientes p where p.id = paciente_id and p.org_id = atendimentos.org_id)
    and (turma_id is null or exists (select 1 from public.turmas t where t.id = turma_id and t.org_id = atendimentos.org_id))
    and (reposicao_de is null or exists (select 1 from public.atendimentos a where a.id = reposicao_de and a.org_id = atendimentos.org_id))
    and (pacote_id is null or exists (select 1 from public.pacotes k where k.id = pacote_id and k.org_id = atendimentos.org_id))
  );

-- Ficha e lembrete só para paciente ativo; ficha só com modelo ativo.
drop policy fichas_preenchidas_insert on public.fichas_preenchidas;
create policy fichas_preenchidas_insert on public.fichas_preenchidas for insert to authenticated
  with check (
    public.is_membro(org_id)
    and exists (select 1 from public.pacientes p where p.id = paciente_id and p.org_id = fichas_preenchidas.org_id and p.ativo)
    and exists (select 1 from public.modelos_ficha m where m.id = modelo_id and m.org_id = fichas_preenchidas.org_id and m.ativo)
  );
drop policy reenvios_insert on public.reenvios_programados;
create policy reenvios_insert on public.reenvios_programados for insert to authenticated
  with check (
    public.is_membro(org_id)
    and exists (select 1 from public.pacientes p where p.id = paciente_id and p.org_id = reenvios_programados.org_id and p.ativo)
  );
