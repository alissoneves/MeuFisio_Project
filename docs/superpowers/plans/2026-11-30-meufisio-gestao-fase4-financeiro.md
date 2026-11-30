# MeuFisio 2.0 — Fase 4: Financeiro — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans (inline) or superpowers:subagent-driven-development. Steps use checkbox (`- [ ]`) syntax.

**Goal:** O profissional vê quanto entrou, quanto falta receber e quanto gastou; vende pacotes de sessões (com saldo que baixa sozinho); recebe um lançamento a receber ao marcar uma sessão como realizada; cobra pelo WhatsApp; fecha o caixa do dia e exporta o período em CSV.

**Architecture:** Tabelas `categorias`, `lancamentos` e `pacotes` com RLS por `is_membro`. A regra "realizado cria o a receber ou baixa o pacote" fica num trigger do banco (atômica e válida para qualquer caminho de atualização). Somas, fluxo, caixa e CSV são módulos puros em `src/lib/financeiro.ts`. Os gráficos são barras simples em HTML/CSS com tabela equivalente para leitores de tela.

**Tech Stack:** Next.js 16 (cacheComponents), React 19, Supabase (Postgres + RLS + pgTAP), zod 4, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-11-30-meufisio-gestao-design.md` §4.2 (regras do realizado), §4.6 e §6. Mockup: `docs/superpowers/specs/mockups/gestao-financeiro.html`.

## Decisões desta fase (registrar no ledger na Task 1)

- **Consumo de pacote automático:** ao marcar a sessão como realizada, se o paciente tem um pacote ativo com saldo, a sessão baixa 1 do pacote mais antigo e **não** gera a receber. Não há seletor de pacote no formulário da agenda.
- **Sem tabela `caixas`:** o caixa do dia é calculado dos lançamentos pagos naquele dia; a abertura é o saldo pago acumulado até o dia anterior. Não há "fechar caixa" gravado; o histórico por dia é a mesma consulta em outras datas.
- **Lançamento não se apaga:** erro de digitação corrige-se editando ou cancelando (`cancelado_em`); cancelado some das somas e fica no histórico.
- **Um lançamento por atendimento:** o índice único em `atendimento_id` torna repetir "realizado" inofensivo.
- **Parcelas:** a venda de um pacote pode ser à vista ou em 2 a 12 parcelas mensais, com a primeira vencendo na data da venda.

## Fora desta fase

- Cobrança integrada (Pix e boleto), conciliação bancária e recibos em PDF: Fase 8.
- Mensalidade recorrente automática do Pilates: o "mensal" é um pacote vendido a cada mês; a recorrência automática fica para depois.
- Pacotes com validade e estorno de sessões.
- Relatórios financeiros em PDF: Fase 7.

## Global Constraints

- Mesmas das fases anteriores: ler o guia do Next em `node_modules/next/dist/docs/` antes de rota, action ou route handler; dados do usuário só em `<Suspense>` + `connection()`; nunca imprimir `SUPABASE_DB_URL` nem chaves; ações do servidor passadas como props a componentes cliente; `UPDATE` por coluna (revoke/grant) para campos imutáveis; fuso `America/Sao_Paulo` pelos helpers de `src/lib/agenda.ts`; scripts longos em arquivo (heredoc grande quebra o Bash).
- **Dinheiro:** `numeric(12,2)`, sempre positivo; o tipo (receita ou despesa) dá o sinal. No código, valores em reais como `number` arredondado a 2 casas; somas arredondam a 2 casas no fim. Entrada em pt-BR ("1.500", "1.500,00", "120,5") pela mesma `lerValor` de `src/lib/atendimentos.ts` (exportá-la).
- Formas de pagamento, exatas: `pix | dinheiro | cartao_debito | cartao_credito | transferencia | convenio`.
- Categorias padrão (criadas para toda organização): Atendimentos, Pacotes, Deslocamento/combustível, Material, Aluguel, Impostos, Cursos, Outros.
- "A receber" = receita não paga e não cancelada. "Em atraso" = a receber com vencimento anterior a hoje (SP).
- CSV: separador `;`, vírgula decimal, UTF-8 com BOM, cabeçalho em português, células que começam com `=`, `+`, `-` ou `@` recebem um apóstrofo à frente (injeção de fórmula).
- Visão do financeiro só para o dono e o profissional; na v1 não há outros papéis, então basta `is_membro`.

## Review Focus

- **Marcar realizado duas vezes ou por dois caminhos:** nunca gera dois lançamentos nem baixa duas sessões (Task 1, pgTAP).
- **Pacote sem saldo:** o trigger não baixa abaixo de zero; a sessão passa a gerar o a receber normal (Task 1).
- **Sessão sem valor:** não gera lançamento (Task 1).
- **Valores:** "1.500", centavos, zero e negativo; soma de muitos lançamentos sem erro de ponto flutuante (Task 2).
- **Fuso e virada de mês:** lançamento pago às 23:30 de SP entra no dia e no mês certos; mês com 28 a 31 dias; virada de ano (Task 2).
- **CSV:** campo com `;`, aspas, quebra de linha e fórmula (Task 2).
- **Parcelas:** divisão com resto de centavos fecha no total exato (Task 3).
- **Lançamento cancelado:** fora de resumo, a receber, caixa e CSV, mas visível no histórico (Task 2 e 4).
- **Outra organização:** não vê nem usa categoria, paciente, atendimento ou pacote alheio (Task 1).

---

### Task 1: Banco — categorias, lançamentos, pacotes e o gatilho do realizado

**Files:**
- Create: `supabase/migrations/0015_financeiro.sql`, `supabase/tests/financeiro.test.sql`

**Interfaces:**
- Produces: `categorias(id, org_id, nome, tipo 'receita'|'despesa'|'ambas', ativa)` com as oito padrão criadas por trigger em `organizacoes` e retroativamente para as existentes; `pacotes(id, org_id, paciente_id, nome, sessoes_total >0, sessoes_usadas >=0 e <= total, valor >=0, ativo, criado_em)`; `lancamentos(id, org_id, tipo, categoria_id, descricao, valor >0, vencimento date, pago_em date null, forma null, paciente_id null, atendimento_id null unique, pacote_id null, cancelado_em null, criado_em, atualizado_em)`; coluna `atendimentos.pacote_id uuid null` (imutável pelo cliente); trigger em `atendimentos` ao passar a `realizado`.

- [ ] **Step 1: Escrever `supabase/tests/financeiro.test.sql` (falha primeiro).** Casos: as oito categorias existem para a organização criada; membro cria lançamento de receita e de despesa; valor 0 e negativo recusados (`23514`); forma inválida recusada (`23514`); categoria, paciente, atendimento ou pacote de outra organização recusados (`42501`); lançamento e pacote não são apagados (`42501`); `org_id` e `atendimento_id` não alteráveis (`42501`); marcar atendimento com valor como `realizado` cria uma receita a receber com o valor, o paciente, o vencimento de hoje em SP e a categoria Atendimentos; marcar de novo (voltando por outro status permitido ou repetindo o update) não duplica; atendimento sem valor não cria nada; com pacote ativo e saldo, baixa 1 do pacote mais antigo, grava `pacote_id` no atendimento e não cria lançamento; pacote sem saldo (`usadas = total`) ou inativo é ignorado e cria o a receber; usuário 2 não enxerga categorias, lançamentos nem pacotes do usuário 1; anônimo sem acesso (`42501`).
- [ ] **Step 2: Rodar `npm run test:db`.** Expected: falha por tabela inexistente.
- [ ] **Step 3: Escrever a migração 0015.** RLS por `is_membro(org_id)`; `with check` de insert/update confere paciente, atendimento, pacote e categoria na mesma organização; `auditar()` e `tocar_atualizado_em` onde couber; `revoke delete`; update por coluna em `lancamentos` (`categoria_id, descricao, valor, vencimento, pago_em, forma, cancelado_em`) e em `pacotes` (`nome, ativo`); `revoke all ... from anon`. A função do trigger de `atendimentos` (`before update of status`, só quando `new.status = 'realizado' and old.status <> 'realizado'`) é `security definer` com `search_path` fixo: se há `valor` ou pacote, escolhe o pacote ativo com saldo do paciente (o de menor `criado_em`) com `for update`; com pacote, incrementa `sessoes_usadas` e define `new.pacote_id`; sem pacote e com `valor`, insere a receita com `on conflict (atendimento_id) do nothing`. O trigger de `organizacoes` insere as oito categorias; a migração também as cria para organizações existentes.
- [ ] **Step 4: `npm run db:push` e `npm run test:db`.** Expected: tudo verde.
- [ ] **Step 5: Commit.**

### Task 2: Regras do financeiro (puro)

**Files:**
- Create: `src/lib/financeiro.ts`, `tests/unit/financeiro.test.ts`
- Modify: `src/lib/atendimentos.ts` (exportar `lerValor`)

**Interfaces:**
- Consumes: `lerValor`, `hojeSP`, `dataDoInstante`, `mesDe`, `somarDias`, `paraInstante` de `src/lib/agenda.ts`.
- Produces: `FORMAS`, `rotuloForma(f)`; `type Lancamento = { id; tipo: "receita"|"despesa"; descricao; valor: number; vencimento: string; pago_em: string | null; forma: string | null; cancelado_em: string | null; categoria?: string; paciente?: string | null }`; `esquemaLancamento()` (zod: tipo, descricao 1–120, valor via `lerValor`, vencimento válido, categoria_id uuid opcional, `pago` boolean + `pago_em` + `forma` quando pago); `esquemaPacote()` (nome, `sessoes_total` 1–200, `valor` ≥ 0, `parcelas` 1–12, `pago` boolean, `forma`); `somar(valores: number[]): number` (em centavos inteiros); `resumoDoMes(l: Lancamento[], mes: string, hoje: string): { recebido; aReceber; emAtraso; despesas; resultado }` (recebido = receitas pagas no mês por `pago_em`; despesas = despesas pagas no mês; a receber = receitas abertas com vencimento no mês; resultado = recebido − despesas; cancelados ignorados); `fluxoSemanal(l: Lancamento[], previstos: { data: string; valor: number }[], mes: string): { inicio: string; realizado: number; previsto: number }[]` (semanas de segunda a domingo que tocam o mês; realizado = entradas − saídas pagas; previsto = receitas abertas por vencimento + atendimentos futuros agendados); `caixaDoDia(l: Lancamento[], data: string): { abertura; entradas; saidas; fechamento; itens: Lancamento[] }`; `parcelar(total: number, n: number, primeiroVencimento: string): { vencimento: string; valor: number }[]` (meses seguintes; o resto de centavos vai na primeira parcela; soma exata); `paraCsv(l: Lancamento[]): string`; `mensagemCobranca(...)` não é necessária (usa o modelo `cobranca` de `whatsapp.ts`).

- [ ] **Step 1: Escrever os testes (falham).** Cobrir tudo o que o Review Focus pede para esta camada: "1.500" e "1.500,00" valem 1500; zero e negativo recusados; `somar([0.1, 0.2])` é 0.3; `resumoDoMes` com pago às 23:30 de SP no último dia do mês, mês de fevereiro, cancelado ignorado, em atraso só antes de hoje; `fluxoSemanal` com virada de ano; `caixaDoDia` com abertura acumulada; `parcelar(100, 3, "2026-01-31")` soma 100,00 (33,34 + 33,33 + 33,33) com vencimentos em 28/02 e 31/03 (último dia quando o dia não existe) e `parcelar(100, 1, ...)` devolve uma; `paraCsv` com cabeçalho, BOM, vírgula decimal, `;` dentro do texto entre aspas, aspas dobradas, quebra de linha e `=SOMA(A1)` com apóstrofo.
- [ ] **Step 2: Rodar e ver falhar.**
- [ ] **Step 3: Implementar `src/lib/financeiro.ts`** com as assinaturas acima; contas em centavos inteiros.
- [ ] **Step 4: Rodar os testes.** Expected: verde.
- [ ] **Step 5: Commit.**

### Task 3: Actions do financeiro

**Files:**
- Create: `src/app/(app)/financeiro/acoes.ts`, `tests/unit/financeiro-acoes.test.ts`

**Interfaces:**
- Consumes: Task 2 (`esquemaLancamento`, `esquemaPacote`, `parcelar`, `resumoDoMes`, `fluxoSemanal`, `caixaDoDia`, `paraCsv`); `exigirOrganizacao`; `criarClienteServidor`.
- Produces: `criarLancamento(form: FormData): Promise<ResultadoAcao>` (redireciona para `/financeiro`); `marcarPago(id: string, form: FormData): Promise<ResultadoAcao>` (`pago_em` e `forma`); `desfazerPagamento(id: string): Promise<void>`; `cancelarLancamento(id: string): Promise<void>`; `venderPacote(pacienteId: string, form: FormData): Promise<ResultadoAcao>` (cria o pacote e a(s) receita(s) da categoria Pacotes com `pacote_id`, em parcelas quando houver, pagas na hora se `pago`); `lancamentosDoPeriodo(de: string, ate: string): Promise<Lancamento[]>` (inclui nome do paciente e da categoria); `categorias(): Promise<{ id; nome; tipo }[]>`; `aReceberPorPaciente(): Promise<{ paciente_id; nome; telefone; total: number; itens: Lancamento[]; emAtraso: boolean }[]>`; `pacotesDoPaciente(id: string)`; `previstosDoMes(mes: string): Promise<{ data: string; valor: number }[]>` (atendimentos agendados ou confirmados futuros com valor); `registrarCobranca` reaproveita `registrarMensagem(pacienteId, null, "cobranca")` da agenda.

- [ ] **Step 1: Escrever os testes com o mesmo mock de fila das fases anteriores (falham).** Validação por campo sem gravar; `org_id` sempre da organização; `marcarPago` grava só `pago_em` e `forma` com filtro de organização; cancelar grava `cancelado_em`; `venderPacote` cria pacote e N receitas com a soma exata, `pacote_id`, categoria Pacotes, e paga a primeira (ou todas, à vista) quando marcado; `aReceberPorPaciente` agrupa, soma, marca atraso e ignora cancelados e pagos; `lancamentosDoPeriodo` filtra organização e datas.
- [ ] **Step 2: Rodar e ver falhar.**
- [ ] **Step 3: Implementar as actions.**
- [ ] **Step 4: Rodar a suíte, `tsc` e lint.** Expected: verde.
- [ ] **Step 5: Commit.**

### Task 4: Telas do financeiro

**Files:**
- Create: `src/app/(app)/financeiro/{page.tsx,novo/page.tsx,a-receber/page.tsx,caixa/page.tsx,exportar/route.ts}`, `src/app/(app)/financeiro/{ResumoMes,FluxoSemanal,ListaLancamentos,FormLancamento,CobrarWhatsApp}.tsx`, `src/app/(app)/pacientes/[id]/{AbaFinanceiro,FormPacote}.tsx` e `src/app/(app)/pacientes/[id]/pacote/novo/page.tsx`, testes de cada componente
- Modify: `src/app/(app)/mais/page.tsx` (Financeiro deixa de ser "em breve"), `src/components/NavInferior.tsx` (link Financeiro visível só na barra lateral, `.so-largo`), `src/app/globals.css`, `src/app/(app)/pacientes/[id]/page.tsx` (aba Financeiro)

**Interfaces:**
- Consumes: Tasks 2 e 3. **Carregar a skill `dataviz` antes de desenhar o fluxo de caixa.**
- Produces: `/financeiro` (seletor de mês; cartões Recebido, A receber, Em atraso, Despesas, Resultado; fluxo de caixa por semana com realizado e previsão, em barras com tabela equivalente para leitores de tela; lista de lançamentos do mês com selo Pago, Aberto, Em atraso ou Cancelado, e ações Marcar pago e Cancelar); `/financeiro/novo`; `/financeiro/a-receber` (por paciente, "Cobrar no WhatsApp" abre `wa.me` com o modelo `cobranca` e `{valor}` e registra o envio); `/financeiro/caixa?d=` (abertura, entradas, saídas, fechamento e itens do dia, com dia anterior e seguinte); `GET /financeiro/exportar?de=&ate=` devolve o CSV (autenticado; sem organização, 401); na ficha, aba Financeiro com o saldo de cada pacote, o a receber do paciente e "Vender pacote".

- [ ] **Step 1: Escrever os testes dos componentes (falham).** `ResumoMes` mostra os cinco valores em reais e a cor do resultado negativo; `FluxoSemanal` tem tabela com `caption` e uma linha por semana; `ListaLancamentos`: selos, "Marcar pago" chama a ação com forma e data, "Cancelar" pede confirmação; `FormLancamento`: campos, erros por campo, "Pago" revela data e forma; `CobrarWhatsApp`: o link usa o modelo da organização com `{valor}` e registra o envio; paciente sem telefone vem desabilitado com o aviso; `AbaFinanceiro` e `FormPacote` (parcelas 1 a 12, soma mostrada); rota de exportação: 401 sem login, cabeçalhos `content-type` CSV e `content-disposition` com o período.
- [ ] **Step 2: Rodar e ver falhar.**
- [ ] **Step 3: Implementar componentes, páginas e rota.** Barra lateral: o item Financeiro aparece só em telas largas (a barra inferior continua com cinco itens).
- [ ] **Step 4: Rodar a suíte, `tsc` e lint.** Expected: verde.
- [ ] **Step 5: Commit.**

### Task 5: Ligação com a agenda e E2E

**Files:**
- Create: `e2e/financeiro.spec.ts`
- Modify: `src/app/(app)/agenda/[id]/page.tsx` (mostrar quando a sessão gerou lançamento ou baixou pacote), `src/app/(app)/page.tsx` e `TelaHoje.tsx` (pendência "N valores em atraso" com link), testes correspondentes

**Interfaces:**
- Consumes: `lancamentosDoPeriodo`, `aReceberPorPaciente` (Task 3).
- Produces: no detalhe do atendimento realizado, a linha "Lançado a receber: R$ X" ou "Baixou 1 sessão do pacote {nome}"; em Hoje, a pendência com a soma em atraso.

- [ ] **Step 1: Escrever os testes (falham).** O detalhe mostra a linha certa nos dois casos e nada quando não há; `TelaHoje` mostra "1 valor em atraso" e "3 valores em atraso" com o total e o link para `/financeiro/a-receber`, e nada quando zero.
- [ ] **Step 2: Rodar e ver falhar.**
- [ ] **Step 3: Implementar.**
- [ ] **Step 4: Escrever `e2e/financeiro.spec.ts`.** Cadastro por convite, paciente, atendimento de hoje com valor R$ 120,00, marcar realizado, ver em `/financeiro` o a receber de R$ 120,00, marcar pago por pix e ver Recebido, lançar uma despesa e ver o resultado; vender um pacote de 3 sessões em 3 parcelas, marcar duas sessões realizadas e ver o saldo cair e nenhuma receita nova; cobrar pelo WhatsApp (link `wa.me` com o valor); caixa do dia com a entrada; exportar o CSV e conferir cabeçalho e uma linha; cancelar um lançamento e ver o resultado voltar. Limpeza na ordem das dependências (`lancamentos`, `pacotes`, `atendimentos`, `pacientes`, `categorias`, `auditoria`, como nos outros E2E).
- [ ] **Step 5: `npm run build`, subir `next start -p 3100` e rodar `E2E_SUPABASE=1 E2E_PORTA=3100 npx playwright test`.** Expected: todos verdes.
- [ ] **Step 6: Commit.**
