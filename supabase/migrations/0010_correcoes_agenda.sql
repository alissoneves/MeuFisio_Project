-- Correções da revisão da Fase 2.
-- A mensagem registrada só pode apontar para paciente e atendimento da própria organização,
-- e o atendimento precisa ser do mesmo paciente.
drop policy mensagens_enviadas_insert on public.mensagens_enviadas;
create policy mensagens_enviadas_insert on public.mensagens_enviadas for insert to authenticated
  with check (
    public.is_membro(org_id)
    and exists (select 1 from public.pacientes p where p.id = paciente_id and p.org_id = mensagens_enviadas.org_id)
    and (
      atendimento_id is null
      or exists (
        select 1 from public.atendimentos a
        where a.id = atendimento_id
          and a.org_id = mensagens_enviadas.org_id
          and a.paciente_id = mensagens_enviadas.paciente_id
      )
    )
  );
