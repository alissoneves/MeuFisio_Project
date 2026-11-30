# MeuFisio 2.0 — Fase 2b: Turmas do Pilates — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans (inline) or superpowers:subagent-driven-development. Steps use checkbox (`- [ ]`) syntax.

**Goal:** O estúdio de Pilates cria turmas (dia da semana, horário, capacidade, alunos fixos), gera as aulas do mês na agenda e marca reposição de uma aula perdida numa vaga livre de outra turma.

**Architecture:** Uma aula é um `atendimentos` de tipo `aula` com `turma_id`. Assim agenda, status e WhatsApp da Fase 2 funcionam sem mudança. `turmas` e `turma_alunos` guardam o horário fixo e os alunos. A capacidade é garantida por trigger no banco. Datas e vagas ficam em `src/lib/turmas.ts` (puro).

**Tech Stack:** Next.js 16 (cacheComponents), React 19, Supabase (Postgres + RLS + pgTAP), zod 4, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-11-30-meufisio-gestao-design.md` §4.2 (Pilates: turma com horário fixo, capacidade e alunos fixos; aulas geradas por mês; reposição em vaga livre de outra turma).

## Fora desta fase (registrar no ledger na Task 1)

- **Plano mensal e cobrança do mensal:** Fase 4 (pacote recorrente).
- **Lista de espera, aula experimental e mais de um horário por turma:** uma turma tem um dia e um horário. Dois horários são duas turmas.
- **Reposição em horário avulso (fora de turma):** a reposição só entra em aula de outra turma com vaga.
- **Prazo e quantidade de reposições por plano:** sem regra na v1.

## Global Constraints

- Mesmas das Fases 1 e 2: ler o guia do Next em `node_modules/next/dist/docs/` antes de rota ou action; dados do usuário só em `<Suspense>` + `connection()`; nunca imprimir `SUPABASE_DB_URL` nem chaves; ações do servidor passadas como props a componentes cliente; `UPDATE` por coluna (revoke/grant) para campos imutáveis (`org_id`, `criado_em`).
- Fuso `America/Sao_Paulo` (`-03:00`): datas e horas pelos helpers de `src/lib/agenda.ts` (`paraInstante`, `somarDias`, `mesDe`, `hojeSP`).
- Dia da semana: 0 = domingo a 6 = sábado (igual à recorrência). Capacidade: 1 a 30. Duração: 5 a 480, padrão 50. Nome da turma: 1 a 60 caracteres.
- A tela de turmas só existe no segmento `pilates` (`notFound()` nos outros).
- Rótulos pelo segmento: `pessoa` = aluno, `unidade` = aula.

## Review Focus

- **Capacidade estourada:** duas reposições ao mesmo tempo na última vaga, ou gerar aulas de uma turma cheia por conta de reposições já marcadas. O trigger do banco recusa a linha acima da capacidade (Task 1, pgTAP).
- **Gerar o mês duas vezes:** não duplica aulas; aluno incluído depois recebe só as aulas que faltam (Task 3).
- **Aula de turma no mesmo horário de outra aula do profissional:** aulas em grupo não geram aviso de conflito entre si (Task 3).
- **Aluno removido da turma:** as aulas futuras ainda agendadas dele são canceladas; o histórico fica (Task 3).
- **Mês sem aquele dia da semana, mês de 28 a 31 dias, virada de ano:** datas certas (Task 2).
- **Reposição de aula que não foi falta nem cancelamento, ou que já tem reposição:** recusada (Task 5).
- **Turma arquivada:** some das listas e não gera aulas, mas as aulas já geradas continuam na agenda (Task 3).

---

### Task 1: Banco — turmas, alunos da turma e capacidade

**Files:**
- Create: `supabase/migrations/0011_turmas.sql`, `supabase/tests/turmas.test.sql`

**Interfaces:**
- Produces: tabelas `turmas(id, org_id, nome, dia_semana, hora text 'HH:MM', duracao_min, capacidade, profissional_id, ativa, criado_em, atualizado_em)`; `turma_alunos(id, org_id, turma_id, paciente_id, desde date, ate date null)`; colunas `atendimentos.turma_id uuid null` e `atendimentos.reposicao_de uuid null` (ambas imutáveis depois de criadas, como `recorrencia_id`); índice único `(turma_id, paciente_id, inicio)` onde `turma_id is not null`; trigger `checar_capacidade_aula`.

- [ ] **Step 1: Escrever `supabase/tests/turmas.test.sql` (pgTAP, falha primeiro).** Casos: membro cria turma e adiciona aluno da própria organização; aluno de outra organização é recusado (`42501`); usuário 2 não enxerga turmas do usuário 1; capacidade 0 e 31 recusadas (`23514`); `dia_semana` 7 recusado; aula com `turma_id` de outra organização recusada; com capacidade 2, a 3ª aula ativa no mesmo `turma_id` e `inicio` é recusada (`P0001`), uma aula cancelada não conta, e cancelar uma libera a vaga; duplicata `(turma_id, paciente_id, inicio)` recusada (`23505`); anônimo sem acesso (`42501`); `turma_id` e `reposicao_de` não são alteráveis por `update` (`42501`).
- [ ] **Step 2: Rodar `npm run test:db`.** Expected: falha por tabela inexistente.
- [ ] **Step 3: Escrever a migração 0011.** RLS com `public.is_membro(org_id)`; em `turma_alunos`, o `with check` exige turma e paciente da mesma organização; em `atendimentos`, a política de insert/update passa a exigir que `turma_id`, quando não nulo, pertença à mesma organização (recriar as políticas de 0009 acrescentando essa condição); `auditar()` em `turmas` e `turma_alunos`; `tocar_atualizado_em` em `turmas`; `revoke all ... from anon`; update por coluna em `turmas` (nome, dia_semana, hora, duracao_min, capacidade, profissional_id, ativa) e `turma_alunos` (só `ate`). O trigger `before insert or update of status` conta aulas com `turma_id` e `inicio` iguais, status diferente de `cancelado`, excluindo a própria linha; se a contagem já for >= `capacidade`, `raise exception` (`P0001`). Antes de contar, `pg_advisory_xact_lock(hashtextextended(turma_id::text || inicio::text, 0))` para serializar reposições simultâneas.
- [ ] **Step 4: `npm run db:push` e `npm run test:db`.** Expected: tudo verde.
- [ ] **Step 5: Commit.**

### Task 2: Regras de turma (puro)

**Files:**
- Create: `src/lib/turmas.ts`, `tests/unit/turmas.test.ts`

**Interfaces:**
- Consumes: `paraInstante`, `somarDias`, `mesDe` de `src/lib/agenda.ts`.
- Produces: `DIAS_SEMANA: string[]` (rótulos "Domingo"…"Sábado"); `nomeDiaSemana(d: number): string`; `datasDoMes(mes: string /* YYYY-MM */, diaSemana: number): string[]` (datas YYYY-MM-DD em ordem); `esquemaTurma` (zod: `nome`, `dia_semana`, `hora`, `duracao_min`, `capacidade`, mensagens em português); `vagasLivres(capacidade: number, ocupacao: number): number` (nunca negativo); `candidatasReposicao(aulas: AulaComVagas[], origem: { turma_id: string; inicio: Date }, agora: Date): AulaComVagas[]` onde `AulaComVagas = { turma_id: string; turma_nome: string; inicio: Date; vagas: number }` — só futuras, com vaga, de outra turma, ordenadas por início; `mesValido(s: string): boolean`.

- [ ] **Step 1: Escrever os testes (falham).** `datasDoMes("2026-02", 2)` (terças de fevereiro de 2026, 28 dias) e um mês com 5 ocorrências; `datasDoMes("2026-12", 5)` cobre dezembro e `"2027-01"` a virada de ano; mês inválido ("2026-13", "abc") devolve `[]` e `mesValido` é falso; `esquemaTurma` recusa capacidade 0, 31, 2,5, nome vazio, hora "25:00", dia 7; aceita os limites 1 e 30; `vagasLivres(6, 8)` é 0; `candidatasReposicao` exclui aula da própria turma, aula passada, aula sem vaga, e ordena por início.
- [ ] **Step 2: Rodar os testes e ver falhar.**
- [ ] **Step 3: Implementar `src/lib/turmas.ts`** com as assinaturas acima (`datasDoMes` percorre o mês por `somarDias` e filtra pelo dia da semana de `paraInstante(data, "12:00")` em UTC).
- [ ] **Step 4: Rodar os testes.** Expected: verde.
- [ ] **Step 5: Commit.**

### Task 3: Actions de turma e geração das aulas do mês

**Files:**
- Create: `src/app/(app)/turmas/acoes.ts`, `tests/unit/turmas-acoes.test.ts`
- Modify: `src/lib/atendimentos.ts` (`COLUNAS_ATENDIMENTO` ganha `turma_id, reposicao_de`; tipo `Atendimento` também)

**Interfaces:**
- Consumes: `esquemaTurma`, `datasDoMes`, `mesValido` (Task 2); `exigirOrganizacao`; `criarClienteServidor`; `paraInstante`, `hojeSP`, `somarDias`.
- Produces (todas exigem organização `pilates`, senão erro "Turmas existem só no Pilates."):
  - `criarTurma(_: unknown, f: FormData): Promise<ResultadoAcao>` — redireciona para `/turmas/[id]`.
  - `editarTurma(id: string, _: unknown, f: FormData): Promise<ResultadoAcao>`.
  - `arquivarTurma(id: string): Promise<void>` e `reativarTurma(id: string): Promise<void>`.
  - `listarTurmas(incluirArquivadas?: boolean): Promise<TurmaResumo[]>` com `alunos_ativos` por turma.
  - `obterTurma(id: string): Promise<TurmaDetalhe | null>` com alunos ativos (`turma_alunos` com `ate` nulo e o nome do paciente).
  - `adicionarAluno(turmaId: string, pacienteId: string): Promise<ResultadoAcao>` — recusa paciente que já está na turma e turma cheia de alunos fixos (alunos ativos >= capacidade).
  - `removerAluno(turmaId: string, pacienteId: string): Promise<void>` — grava `ate = hoje` e cancela as aulas futuras `agendado`/`confirmado` desse aluno nessa turma.
  - `gerarAulasDoMes(turmaId: string, mes: string): Promise<{ ok: true; criadas: number } | { ok: false; erro: string }>` — para cada data de `datasDoMes`, a partir de hoje (não gera no passado), cria uma aula por aluno ativo: `tipo: "aula"`, `local: "consultorio"`, `status: "agendado"`, `turma_id`, `profissional_id` da turma, `duracao_min` da turma; insere com `upsert(..., { onConflict: "turma_id,paciente_id,inicio", ignoreDuplicates: true })`. Recusa turma arquivada ("Turma arquivada.") e mês inválido. Não faz verificação de conflito.
  - `aulasDaTurmaNoMes(turmaId: string, mes: string): Promise<AulaDaTurma[]>` (data, hora, quantidade de alunos confirmados/agendados).

- [ ] **Step 1: Escrever os testes com o mesmo estilo de mock de `agenda-acoes.test.ts` (falham).** Segmento não pilates é recusado; `criarTurma` valida o esquema e devolve erros por campo; `gerarAulasDoMes` cria N alunos × M datas no futuro, ignora datas passadas, usa `onConflict` com `ignoreDuplicates` (segunda chamada não duplica), recusa turma arquivada e mês inválido e não consulta conflitos; `adicionarAluno` recusa duplicado e turma cheia; `removerAluno` grava `ate` e cancela só as futuras abertas (filtros por `turma_id`, `paciente_id`, `inicio >= agora`, `status in (agendado, confirmado)`).
- [ ] **Step 2: Rodar e ver falhar.**
- [ ] **Step 3: Implementar as actions** como acima, seguindo o padrão de `src/app/(app)/agenda/acoes.ts` (`ERRO_GERAL`, `errosPorCampo`).
- [ ] **Step 4: Rodar a suíte.** Expected: verde.
- [ ] **Step 5: Commit.**

### Task 4: Telas de turmas

**Files:**
- Create: `src/app/(app)/turmas/{page,nova/page,[id]/page}.tsx`, `src/app/(app)/turmas/{FormTurma,AlunosDaTurma,GerarAulas}.tsx`, `tests/unit/{form-turma,alunos-da-turma,gerar-aulas}.test.tsx`
- Modify: `src/app/(app)/mais/page.tsx` (link "Turmas" só para pilates), `src/components/NavApp.tsx` se a navegação precisar de atalho (não precisa: Turmas fica em Mais)

**Interfaces:**
- Consumes: ações da Task 3 como props dos componentes cliente.
- Produces: `/turmas` (lista com dia, horário, `n/capacidade` alunos, botão "Nova turma"; arquivadas em seção recolhida), `/turmas/nova`, `/turmas/[id]` (dados da turma, alunos com "Remover", seletor para "Adicionar aluno", seletor de mês + botão "Gerar aulas de {mês}" com a quantidade criada, lista das aulas do mês).

- [ ] **Step 1: Escrever os testes dos três componentes (falham).** `FormTurma`: campos "Nome da turma", "Dia da semana", "Hora", "Duração (min)", "Capacidade", erros por campo ligados por `aria-describedby`; `AlunosDaTurma`: lista, "Remover" chama a ação com o id, "Adicionar" só habilitado com aluno escolhido, aviso quando a turma está cheia, lista vazia orienta; `GerarAulas`: o botão chama a ação com o mês escolhido, mostra "N aulas criadas" ou "Aulas já geradas" quando 0, e o erro como alerta.
- [ ] **Step 2: Rodar e ver falhar.**
- [ ] **Step 3: Implementar componentes e páginas** (reusar `CampoTexto`/`CampoSelect`, classes `cartao`, `botao-forte`; páginas com `connection()` e `<Suspense>`; `notFound()` fora do pilates). Em Mais, trocar o item por link quando `segmento === "pilates"`.
- [ ] **Step 4: Rodar a suíte, `tsc` e lint.** Expected: verde.
- [ ] **Step 5: Commit.**

### Task 5: Reposição e E2E do Pilates

**Files:**
- Create: `src/app/(app)/agenda/[id]/reposicao/page.tsx`, `src/app/(app)/agenda/[id]/reposicao/EscolherReposicao.tsx`, `e2e/pilates.spec.ts`, `tests/unit/{reposicao-acoes,escolher-reposicao}.test.ts(x)`
- Modify: `src/app/(app)/agenda/acoes.ts` (`aulasComVaga`, `marcarReposicao`), `src/app/(app)/agenda/[id]/page.tsx` (botão "Marcar reposição" quando a aula tem `turma_id` e o status é `faltou` ou `cancelado` e ainda não há reposição), `CartaoAtendimento` (mostra o nome da turma nas aulas)

**Interfaces:**
- Consumes: `candidatasReposicao`, `vagasLivres` (Task 2); `AulaComVagas`.
- Produces: `aulasComVaga(atendimentoId: string): Promise<AulaComVagas[]>` — próximas aulas de outras turmas ativas (30 dias à frente) com vaga, calculando a ocupação por `(turma_id, inicio)` sem contar canceladas; `marcarReposicao(origemId: string, turmaId: string, inicioISO: string): Promise<ResultadoAcao>` — recusa origem que não seja aula de turma em `faltou`/`cancelado`, origem que já tem reposição (`reposicao_de = origemId` existente), destino sem vaga (a mensagem do trigger vira "Essa aula ficou sem vaga."), e destino que não é uma aula existente da turma; cria o atendimento do aluno com `turma_id` do destino, `reposicao_de = origemId`.

- [ ] **Step 1: Escrever os testes (falham).** Ação: origem agendada recusada; origem sem turma recusada; reposição repetida recusada; destino da mesma turma recusado; destino cheio devolve "Essa aula ficou sem vaga."; caso feliz grava `reposicao_de`. Componente: lista as aulas com dia, hora, turma e vagas; "Marcar" chama a ação; lista vazia diz que não há vaga nos próximos 30 dias.
- [ ] **Step 2: Rodar e ver falhar.**
- [ ] **Step 3: Implementar ação, tela e botão.**
- [ ] **Step 4: Escrever `e2e/pilates.spec.ts`.** Cadastro por convite no segmento Pilates, dois alunos, turma de capacidade 1 numa terça às 18:00 e outra de capacidade 2 na quarta, alunos fixos, "Gerar aulas" do mês atual (aulas só do futuro; se o mês atual não tiver mais nenhuma data futura, usar o próximo mês), gerar de novo e conferir "Aulas já geradas", marcar uma aula como "Faltou", abrir "Marcar reposição", escolher a aula da outra turma e conferir que ela aparece na agenda daquele dia; remover um aluno e conferir que a aula futura dele sumiu. Limpeza do que o teste criou, na ordem das dependências (como `agenda.spec.ts`), incluindo `turma_alunos` e `turmas`.
- [ ] **Step 5: `npm run build`, subir `next start -p 3100` e rodar `E2E_SUPABASE=1 E2E_PORTA=3100 npx playwright test`.** Expected: todos verdes.
- [ ] **Step 6: Commit.**
