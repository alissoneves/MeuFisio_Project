# Fase 5b: fichas customizadas e reenvio programado — plano de implementação

> **Para agentes:** SUB-SKILL OBRIGATÓRIA: superpowers:subagent-driven-development ou superpowers:executing-plans. Passos com caixas `- [ ]`.

**Meta:** o profissional cria modelos de ficha e preenche fichas por paciente (histórico imutável com cópia dos campos); e programa lembretes de reenvio do questionário que aparecem em Hoje.

**Arquitetura:** três tabelas novas com RLS e auditoria; regras puras em `src/lib/fichas.ts` e `src/lib/reenvios.ts`; ações de servidor com o cliente autenticado (sem admin); telas no padrão das existentes.

**Tecnologias:** Next.js (server actions), Supabase (migração, RLS, pgTAP), Zod, Vitest, Playwright. Padrões: `supabase/migrations/0022_biblioteca_exercicios.sql`, `src/app/(app)/exercicios/biblioteca-acoes.ts`, `src/app/(app)/avaliacoes/acoes.ts`.

**Spec:** `docs/superpowers/specs/2026-12-03-fase5b-fichas-reenvio-design.md`.

## Restrições globais
- Textos em português do Brasil. Tudo por `org_id` com RLS (`public.is_membro`).
- Ficha preenchida: só insert e select (sem update nem delete). Guarda cópia: `[{ rotulo, tipo, unidade?, valor }]`.
- Campos: 1 a 20 por modelo; tipos `numero | texto | nota | sim_nao`; `nota` vale 0 a 10 inteiro; `texto` até 200 caracteres; `numero` finito, até 3 casas; rótulo 1 a 60; nome do modelo 1 a 60.
- Reenvio: intervalos permitidos 7, 14 ou 30 dias; um lembrete ativo por (paciente, escala); só escalas em `ESCALAS_PACIENTE`.
- Antes de cada commit: `npx vitest run`, `npx tsc --noEmit` e `npx eslint src` verdes (PowerShell, `C:\` maiúsculo).

## Foco da revisão
- Mudar o modelo depois não altera fichas já preenchidas.
- Preencher com valor fora do tipo (nota 11, número "abc", campo obrigatório vazio) é recusado.
- Modelo arquivado some da escolha de preenchimento, mas as fichas dele continuam no histórico.
- Paciente arquivado ou de outra organização: recusado ao preencher ou programar.
- Lembrete de paciente arquivado não aparece em Hoje; lembrete cumprido avança e sai de Hoje.

---

### Tarefa 1: Migração 0024 e testes de banco
**Arquivos:** criar `supabase/migrations/0024_fichas_e_reenvios.sql`, `supabase/tests/fichas.test.sql` (modelo: `supabase/tests/biblioteca.test.sql`).
**Produz:**
- `modelos_ficha(id, org_id, nome text 1..60, campos jsonb not null (array, 1..20 itens), ativo bool default true, criado_em)`; grants: select; insert(org_id, nome, campos); update(nome, campos, ativo).
- `fichas_preenchidas(id, org_id, paciente_id, modelo_id, nome_modelo text, campos jsonb not null, criado_por uuid default auth.uid(), criado_em)`; grants: select; insert(org_id, paciente_id, modelo_id, nome_modelo, campos). Sem update/delete.
- `reenvios_programados(id, org_id, paciente_id, escala_id text 1..80, intervalo_dias smallint check in (7,14,30), proximo_em date not null, criado_em)`; único `(paciente_id, escala_id)`; grants: select; insert(org_id, paciente_id, escala_id, intervalo_dias, proximo_em); update(intervalo_dias, proximo_em); delete.
- Insert policies conferem paciente e modelo da mesma organização; auditoria (`public.auditar()`) nas três.
- [ ] **1.** Escrever `fichas.test.sql` (falha antes da migração): outra organização não vê nada; ficha com paciente ou modelo de outra organização falha (42501); update e delete em `fichas_preenchidas` falham; segundo lembrete do mesmo (paciente, escala) falha (23505); intervalo 10 falha (23514); `campos` vazio falha.
- [ ] **2.** `npm run test:db -- fichas.test.sql`; esperado: falha por tabela inexistente.
- [ ] **3.** Escrever a migração, aplicar com `npm run db:push`.
- [ ] **4.** `npm run test:db` inteiro; esperado: todos ok. Commit `feat(db): fichas customizadas e reenvios programados`.

### Tarefa 2: Regras puras (`src/lib/fichas.ts`, `src/lib/reenvios.ts`)
**Arquivos:** criar `src/lib/fichas.ts`, `src/lib/reenvios.ts`, `tests/unit/fichas.test.ts`, `tests/unit/reenvios.test.ts`.
**Produz:**
- `export type TipoCampo = "numero" | "texto" | "nota" | "sim_nao"`; `export type CampoModelo = { id: string; rotulo: string; tipo: TipoCampo; unidade?: string }`; `export type CampoPreenchido = { rotulo: string; tipo: TipoCampo; unidade?: string; valor: number | string | boolean | null }`.
- `export function lerModelo(entrada: unknown): { ok: true; dados: { nome: string; campos: CampoModelo[] } } | { ok: false; erros: Record<string, string> }` (aplica os limites das restrições globais; gera `id` `c1`, `c2`… quando faltar; rótulos duplicados recusados).
- `export function lerPreenchimento(campos: CampoModelo[], valores: Record<string, unknown>): { ok: true; copia: CampoPreenchido[] } | { ok: false; erros: Record<string, string> }` (campo vazio fica `null`, mas ficha inteira vazia é recusada; `nota` 0..10 inteiro; `numero` aceita vírgula decimal; `sim_nao` aceita `"sim"|"nao"`).
- `export const INTERVALOS_REENVIO = [7, 14, 30] as const`; `export function proximaData(hoje: string, intervalo: number): string` (usa `somarDias`); `export function lembreteVencido(proximoEm: string, hoje: string): boolean` (`proximoEm <= hoje`).
- [ ] **1.** Testes com os valores acima como asserts (nota 11 recusada; "7,5" vira 7.5; ficha toda vazia recusada; 21 campos recusado; rótulo repetido recusado; `proximaData("2026-12-03", 14) === "2026-12-17"`; `lembreteVencido` no mesmo dia é verdadeiro).
- [ ] **2.** Rodar e ver falhar. **3.** Implementar as assinaturas. **4.** Rodar, `tsc`, commit `feat: regras puras de fichas e reenvios`.

### Tarefa 3: Ações de fichas (`src/app/(app)/mais/fichas/acoes.ts`)
**Arquivos:** criar `src/app/(app)/mais/fichas/acoes.ts`, `tests/unit/fichas-acoes.test.ts` (modelo de simulação: `tests/unit/biblioteca-acoes.test.ts`).
**Consome:** `lerModelo`, `lerPreenchimento`. **Produz** (`"use server"`, `exigirOrganizacao`):
- `listarModelos(incluirArquivados?: boolean): Promise<ModeloFicha[]>` com `ModeloFicha = { id: string; nome: string; campos: CampoModelo[]; ativo: boolean }`.
- `criarModelo(entrada: unknown): Promise<ResultadoAcao>`, `atualizarModelo(id: string, entrada: unknown): Promise<ResultadoAcao>`, `arquivarModelo(id: string, ativo: boolean): Promise<ResultadoAcao>`.
- `preencherFicha(pacienteId: string, modeloId: string, valores: Record<string, unknown>): Promise<ResultadoAcao>` (modelo ativo da organização, paciente ativo da organização, grava `nome_modelo` e `campos` como cópia).
- `fichasDoPaciente(pacienteId: string): Promise<FichaPreenchida[]>` com `{ id, nome_modelo, campos: CampoPreenchido[], criado_em }`, mais recente primeiro.
- [ ] **1.** Testes: criar valida; preencher grava a cópia (não o modelo vivo); modelo arquivado recusado; paciente arquivado ou não encontrado recusado; `fichasDoPaciente` filtra por `org_id` e `paciente_id` e ordena `criado_em` decrescente; atualizar modelo não toca `fichas_preenchidas`.
- [ ] **2–4.** Falhar, implementar, passar (suíte, `tsc`); commit `feat: ações de fichas customizadas`.

### Tarefa 4: Telas de gestão dos modelos (Mais > Fichas)
**Arquivos:** criar `src/app/(app)/mais/fichas/page.tsx`, `FormModeloFicha.tsx` (cliente: nome e lista de campos com tipo, unidade, adicionar/remover campo), `tests/unit/fichas-telas.test.tsx`; modificar `src/app/(app)/mais/page.tsx` (link "Fichas de avaliação").
- [ ] **1.** Testes: adicionar e remover campos na tela; salvar chama `criar` com `{ nome, campos }`; erros por campo aparecem em `role="alert"`; lista mostra modelos e botão "Arquivar" / "Reativar".
- [ ] **2–4.** Falhar, implementar, passar; commit `feat: tela de modelos de ficha`.

### Tarefa 5: Preencher ficha e histórico na aba Avaliações
**Arquivos:** criar `src/app/(app)/pacientes/[id]/ficha/[modeloId]/page.tsx` e `FormFicha.tsx` (cliente: um campo por tipo), `src/app/(app)/pacientes/[id]/HistoricoFichas.tsx`, `tests/unit/ficha-telas.test.tsx`; modificar `src/app/(app)/pacientes/[id]/page.tsx` (função `Avaliacoes` carrega modelos ativos e fichas) e `AbaAvaliacoes.tsx` (nova seção "Fichas").
- [ ] **1.** Testes: `FormFicha` mostra campo numérico, texto, nota 0–10 e sim/não; enviar chama `preencher(pacienteId, modeloId, valores)`; erro por campo com `aria-invalid`; sem rede (promessa rejeitada) destrava o botão e mostra `MSG_SEM_REDE`; `HistoricoFichas` mostra data, nome do modelo e `rótulo: valor (unidade)` e avisa quando vazio.
- [ ] **2–4.** Falhar, implementar, passar; commit `feat: preencher ficha e histórico no paciente`.

### Tarefa 6: Reenvio programado
**Arquivos:** criar `src/app/(app)/avaliacoes/reenvios.ts` (`"use server"`), `src/app/(app)/pacientes/[id]/ReenvioSelect.tsx`, `src/app/(app)/LembretesReenvio.tsx`, `tests/unit/reenvios-acoes.test.ts`, `tests/unit/reenvios-telas.test.tsx`; modificar `src/app/(app)/avaliacoes/acoes.ts` (`criarQuestionario` avança o lembrete), `AbaAvaliacoes.tsx`, `src/app/(app)/page.tsx`.
**Produz:**
- `programarReenvio(pacienteId: string, escalaId: string, intervalo: number | null): Promise<ResultadoAcao>` (`null` cancela; intervalo fora de 7/14/30 ou escala fora de `ESCALAS_PACIENTE` recusado; faz upsert por (paciente, escala) com `proximo_em = proximaData(hoje, intervalo)`).
- `reenviosDoPaciente(pacienteId: string): Promise<{ escala_id: string; intervalo_dias: number; proximo_em: string }[]>`.
- `lembretesDeHoje(): Promise<{ id: string; pacienteId: string; paciente: string; escalaId: string; escala: string }[]>` (vencidos até hoje e só de pacientes ativos).
- Em `criarQuestionario`, depois de criar o link com sucesso: se existe lembrete ativo do (paciente, escala), `update proximo_em = proximaData(hoje, intervalo_dias)`; falha nessa atualização não derruba o envio.
- [ ] **1.** Testes de ações: intervalo inválido, escala não enviável, cancelar com `null` (delete), upsert com a data certa, `lembretesDeHoje` ignora paciente arquivado e futuro; `criarQuestionario` avança o lembrete e segue ok se a atualização falhar.
- [ ] **2.** Testes de tela: `ReenvioSelect` com opções "Não repetir / A cada 7 / 14 / 30 dias" chama `programarReenvio`; `LembretesReenvio` mostra "Reenviar END para Maria" com link `/pacientes/<id>?aba=avaliacoes` e some quando a lista é vazia.
- [ ] **3–5.** Falhar, implementar, passar; commit `feat: lembretes de reenvio do questionário`.

### Tarefa 7: Exportação, privacidade e E2E
**Arquivos:** modificar `src/app/(app)/pacientes/[id]/exportar/dados.ts` (incluir `fichas_preenchidas` e `reenvios_programados`), `tests/unit/exportar-paciente.test.ts`, `src/app/privacidade/page.tsx` (fichas preenchidas entram em "Dos pacientes"), `tests/unit/paginas-legais.test.tsx`; criar `e2e/fichas.spec.ts` (modelo: `e2e/biblioteca.spec.ts`, sem YouTube).
- [ ] **1.** Testes unitários novos (exportação e privacidade) e ver falhar. **2.** Implementar.
- [ ] **3.** E2E: criar modelo "Medidas do joelho" com um campo número "Flexão" (graus) e um nota; preencher para o paciente; ver no histórico; programar "A cada 7 dias" na END; mexer a data no banco (admin) para vencer e ver o lembrete em Hoje; enviar o questionário e ver o lembrete sumir. Limpeza das três tabelas no `afterAll`.
- [ ] **4.** `npm run build`, subir `npx next start -p 3101`, `E2E_SUPABASE=1 E2E_PORTA=3101 npx playwright test e2e/fichas.spec.ts`; esperado: verde. Commit.

---
**Revisão do plano contra o spec:** fichas (T1–T5), reenvio (T1, T6), exportação e privacidade (T7), PSFS fora (registrado no spec). Assinaturas conferidas entre tarefas (`CampoModelo`, `CampoPreenchido`, `ResultadoAcao`, `proximaData`).
