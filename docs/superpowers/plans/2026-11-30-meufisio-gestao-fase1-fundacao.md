# MeuFisio 2.0 — Fase 1: Fundação — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Transformar a casca da v1 no app de gestão. Ao final, quem entra cria o consultório no onboarding (com segmento), cadastra e busca pacientes, e navega pela nova barra (Hoje · Agenda · + · Pacientes · Mais), com a nova identidade visual. As rotas de diagnóstico da v1 ficam desativadas.

**Architecture:** Multiempresa no Postgres. `organizacoes` + `membros` com RLS por `is_membro(org_id)`. A org é criada por uma RPC `security definer`. O proxy, que já lê `perfis` a cada request, passa a checar se o usuário tem organização e redireciona para `/boas-vindas`. Assim nenhum layout precisa de dados dinâmicos fora de `Suspense` (`cacheComponents: true`). Rótulos por segmento ficam num módulo puro (`src/lib/segmento.ts`).

**Tech Stack:** Next.js 16.4 (App Router, `cacheComponents`, server actions), React 19.3, Supabase (Postgres + RLS + pgTAP), zod 4, Tailwind 4, Vitest 5 + Testing Library, Playwright.

**Spec:** `docs/superpowers/specs/2026-11-30-meufisio-gestao-design.md` (seções 3, 4.1, 4.4, 5, 6, 7). Mockups em `docs/superpowers/specs/mockups/gestao-*.html` e `gestao-base.css`.

## Global Constraints

- Next 16 não é o Next do treinamento. Antes de escrever código de rota, layout, server action ou proxy, leia o guia em `node_modules/next/dist/docs/`.
- `cacheComponents: true`: dados do usuário só dentro de `<Suspense>` + `await connection()`. Siga o padrão de `src/app/(app)/perfil/page.tsx`.
- Nunca imprimir `SUPABASE_DB_URL` nem as chaves. Os scripts `db:push` e `test:db` já evitam isso.
- Vitest: rodar pelo PowerShell com o caminho iniciando em `C:\` maiúsculo (`cd C:\Projects\...; npx vitest run ...`).
- E2E contra o banco: `E2E_SUPABASE=1 E2E_PORTA=3100`. Os testes apagam só os e-mails e convites que eles mesmos criam.
- Supabase de dev pausado (ENOTFOUND): pedir ao usuário para reativar, depois rodar `ipconfig /flushdns`.
- Toda tabela de negócio tem `id uuid default gen_random_uuid()`, `org_id`, `criado_em` e `atualizado_em`, com RLS por `public.is_membro(org_id)`.
- Textos da interface em português, voz ativa, sentence case. Botões dizem a ação ("Cadastrar paciente", não "Enviar").
- Identidade (dos mockups):
  - cores: tinta `#0f2a22`, papel `#f3f7f5`, verde `#0a8a5f`, menta `#3ee6a8`, água `#1fb6d4`, âmbar `#d98a0b`;
  - fonte Manrope com números tabulares;
  - a palavra "MeuFisio" sai num peso só, 800.
- Segmentos: `domiciliar | clinica | pilates`. Rótulos exatos estão na Task 2.
- Fuso dos horários exibidos: `America/Sao_Paulo`.

## Review Focus

- **Telefone em formatos variados** ("(11) 98765-4321", "+55 11 98765-4321", fixo de 8 dígitos, sem DDD): deve normalizar para `55DDDNÚMERO` ou recusar com mensagem clara. Coberto na Task 4.
- **Usuário de outra organização** tentando ler ou alterar paciente por id na URL: deve ver 404, nunca os dados. Coberto por pgTAP na Task 1 e teste de action na Task 4.
- **Duplo envio do onboarding** (toque duplo ou voltar e reenviar): não cria duas organizações. A RPC recusa com "Você já tem um consultório."; teste na Task 1.
- **Domiciliar sem endereço:** o cadastro do paciente é recusado com a mensagem do campo. Clínica e Pilates aceitam sem endereço. Coberto na Task 4.
- **Link antigo da v1** (`/casos/...`, `/investigar/...` salvo no celular): redireciona para `/` sem erro. A API antiga responde 404 JSON. Coberto na Task 3.

---

### Task 1: Organizações, membros, auditoria e pacientes no banco

**Files:**
- Create: `supabase/migrations/0006_organizacoes.sql`
- Create: `supabase/migrations/0007_pacientes.sql`
- Create: `supabase/tests/organizacoes.test.sql`

**Interfaces:**
- Produces (SQL):
  - `public.organizacoes(id, nome, segmento, documento, crefito, telefone, cidade, logo_path, config jsonb, criado_em, atualizado_em)`.
  - `public.membros(org_id, user_id, papel, criado_em)`: pk `(org_id, user_id)`; papel em `dono | profissional | recepcao`.
  - `public.auditoria(id bigint identity, org_id, user_id, tabela, registro_id uuid, acao text, em timestamptz)`.
  - `public.is_membro(p_org uuid) returns boolean`: stable, security definer.
  - `public.criar_organizacao(p_nome text, p_segmento text, p_crefito text, p_telefone text, p_cidade text) returns uuid`: security definer, só para `authenticated`. Cria a org e o membro `dono` com `auth.uid()`.
    - Lança `'Você já tem um consultório.'` (P0001) se o usuário já for membro.
    - Lança `'Segmento inválido.'` para segmento fora da lista.
  - `public.auditar()`: trigger function genérica (`after insert or update or delete`) que grava em `auditoria` com `auth.uid()`.
  - `public.tocar_atualizado_em()`: trigger `before update` que seta `atualizado_em = now()`.
  - `public.pacientes`, com as colunas:
    - `nome text not null` (2–160);
    - `nascimento date`;
    - `cpf text` (check `^\d{11}$`);
    - `telefone text` (check `^55\d{10,11}$`);
    - `email`;
    - `cep, logradouro, numero, complemento, bairro, cidade, uf` (check `^[A-Z]{2}$`), `referencia`;
    - `lat numeric(9,6), lng numeric(9,6)`;
    - `contato_emergencia_nome, contato_emergencia_telefone`;
    - `convenio, queixa_principal, diagnostico_clinico, observacoes`;
    - `consentimento_em timestamptz not null`;
    - `ativo boolean not null default true`.
  - FK `org_id references organizacoes on delete restrict`. Índice `(org_id, lower(nome))`. Triggers `auditar` e `tocar_atualizado_em`.

- [ ] **Step 1: Preparar o worktree**

Em `C:\Projects\MeuFisio_Project\.claude\worktrees\meufisio-gestao`:
1. Rode `npm ci`.
2. Copie `.env.local` e `AGENTS.md` de `..\meufisio-v1\` com `Copy-Item`, sem exibir o conteúdo.
3. Confira que `git status` não lista `.env.local`.

Esperado: `npm ci` sem erro.

- [ ] **Step 2: Escrever o teste pgTAP `supabase/tests/organizacoes.test.sql`**

Siga a estrutura de `supabase/tests/rls.test.sql`: `begin`, pgtap, usuários via `pg_temp.novo_usuario` com `cadastro_publico` ligado, `set local role authenticated` e `set local request.jwt.claims` para agir como cada usuário, e `rollback` no fim. As asserções:
- `criar_organizacao` como u1 (domiciliar) retorna um uuid, e u1 vira `dono` em `membros`.
- Segunda chamada de u1: `throws_ok(..., 'P0001', 'Você já tem um consultório.')`.
- Segmento `'academia'`: `throws_ok(..., 'P0001', 'Segmento inválido.')`.
- u2 cria a própria org. Como u2, `select count(*) from organizacoes` = 1 e `from pacientes where org_id = <org de u1>` = 0.
- Como u1, `insert into pacientes` na própria org funciona (`lives_ok`). Na org de u2 falha por RLS (`throws_ok` com `42501`).
- Como u2, `update pacientes set nome = 'x' where id = <paciente de u1>` afeta 0 linhas.
- Paciente sem `consentimento_em`: `throws_ok` com `23502`.
- Depois do insert de u1, existe 1 linha em `auditoria` com `tabela = 'pacientes'`, `acao = 'INSERT'` e `user_id` = u1.
- Insert direto em `membros` como u1 é recusado (sem policy de insert).

- [ ] **Step 3: Rodar e ver falhar**

Run: `npm run test:db -- organizacoes.test.sql`
Expected: ERRO, porque a função `criar_organizacao` não existe.

- [ ] **Step 4: Escrever `0006_organizacoes.sql` e `0007_pacientes.sql`**

RLS:
- `organizacoes`: select e update por `is_membro(id)`; sem insert e sem delete diretos.
- `membros`: select por `is_membro(org_id)`; sem insert, update ou delete diretos.
- `auditoria`: select por `is_membro(org_id)`; escrita só pela trigger (security definer).
- `pacientes`: select, insert e update por `is_membro(org_id)`. Sem delete: pacientes são arquivados com `ativo = false`.

`criar_organizacao`:
- valida `char_length(trim(p_nome)) between 2 and 120`, com a mensagem `'Informe o nome do consultório.'`;
- usa `revoke all ... from public, anon` e `grant execute ... to authenticated`, como em `0002_rls.sql`.

- [ ] **Step 5: Aplicar e rodar os testes de banco**

Run: `npm run db:push`, depois `npm run test:db`.
Expected: todos os arquivos `ok`, incluindo `cadastro`, `rls` e `parecidos`, que não podem regredir.

- [ ] **Step 6: Commit**

```bash
git add supabase/migrations/0006_organizacoes.sql supabase/migrations/0007_pacientes.sql supabase/tests/organizacoes.test.sql
git commit -m "feat(db): organizações, membros, auditoria e pacientes com RLS por organização"
```

---

### Task 2: Segmentos e formatação de datas

**Files:**
- Create: `src/lib/segmento.ts`
- Create: `src/lib/datas.ts`
- Test: `tests/unit/segmento.test.ts`, `tests/unit/datas.test.ts`

**Interfaces:**
- Produces:
  - `type Segmento = "domiciliar" | "clinica" | "pilates"`; `const SEGMENTOS: readonly Segmento[]`; `ehSegmento(v: unknown): v is Segmento`.
  - `type Rotulos = { nome: string; descricao: string; pessoa: { singular: string; plural: string }; unidade: { singular: string; plural: string }; enderecoObrigatorio: boolean }`.
  - `rotulos(s: Segmento): Rotulos`.
  - `dataCurta(d: Date): string`: por exemplo `"Segunda, 30 nov"`, no fuso `America/Sao_Paulo`.
  - `idadeEm(nascimento: string /* YYYY-MM-DD */, hoje: Date): number`.

Valores exatos de `rotulos`:

| | nome | descricao | pessoa | unidade | enderecoObrigatorio |
|---|---|---|---|---|---|
| domiciliar | "Fisioterapia domiciliar" | "Atendo na casa dos pacientes" | paciente/pacientes | visita/visitas | true |
| clinica | "Clínica ou consultório" | "Atendo no meu espaço" | paciente/pacientes | sessão/sessões | false |
| pilates | "Estúdio de Pilates" | "Dou aulas em turmas" | aluno/alunos | aula/aulas | false |

- [ ] **Step 1: Escrever os testes**

```ts
// segmento.test.ts
expect(rotulos("pilates").pessoa.plural).toBe("alunos");
expect(rotulos("domiciliar").unidade.plural).toBe("visitas");
expect(rotulos("domiciliar").enderecoObrigatorio).toBe(true);
expect(rotulos("clinica").enderecoObrigatorio).toBe(false);
expect(ehSegmento("clinica")).toBe(true);
expect(ehSegmento("academia")).toBe(false);
expect(SEGMENTOS).toEqual(["domiciliar", "clinica", "pilates"]);

// datas.test.ts
expect(dataCurta(new Date("2026-11-30T12:00:00Z"))).toBe("Segunda, 30 nov");
expect(dataCurta(new Date("2026-12-01T02:30:00Z"))).toBe("Segunda, 30 nov"); // ainda 30/11 em SP
expect(idadeEm("1948-05-10", new Date("2026-11-30T12:00:00Z"))).toBe(78);
expect(idadeEm("1948-12-10", new Date("2026-11-30T12:00:00Z"))).toBe(77);
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run tests/unit/segmento.test.ts tests/unit/datas.test.ts`
Expected: FAIL, porque os módulos não existem.

- [ ] **Step 3: Implementar**

Em `dataCurta`, use `Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", weekday: "long", day: "numeric", month: "short" })` via `formatToParts`. Remova o ponto do mês ("nov."), mantenha só a primeira palavra do dia da semana ("segunda-feira" vira "Segunda") e capitalize a inicial.

- [ ] **Step 4: Rodar e ver passar**

Run: o mesmo comando do Step 2. Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/lib/segmento.ts src/lib/datas.ts tests/unit/segmento.test.ts tests/unit/datas.test.ts
git commit -m "feat: rótulos por segmento e datas no fuso de São Paulo"
```

---

### Task 3: Acesso — exigir organização e desativar as rotas da v1

**Files:**
- Modify: `src/lib/acesso.ts` (`EstadoAcesso`, `destinoDeAcesso`, nova `rotaDesativada`)
- Modify: `src/proxy.ts`
- Modify: `src/app/(app)/layout.tsx` (remover `SincronizarCasos` e `AquecerTelas`, que aquecem as telas antigas)
- Modify: `src/app/termos/acoes.ts`: depois de aceitar, `redirect("/")` continua; o proxy leva a `/boas-vindas`
- Delete: `e2e/fluxo.spec.ts`, `e2e/offline.spec.ts` (fluxos do produto antigo); `src/app/(app)/Inicio.tsx` e `tests/unit/inicio.test.tsx` (tela inicial antiga, substituída na Task 6)
- Test: `tests/unit/acesso.test.ts` (ampliar)

**Interfaces:**
- Produces:
  - `EstadoAcesso` ganha `temOrganizacao: boolean`.
  - `destinoDeAcesso(estado, caminho)`:
    - com tudo completo e sem organização, devolve `"/boas-vindas"` para qualquer rota privada diferente de `/boas-vindas`;
    - com organização, acessar `/boas-vindas` devolve `"/"`;
    - `/boas-vindas` é privada, então exige login, e-mail confirmado e termos aceitos.
  - `rotaDesativada(caminho: string): boolean`: verdadeiro para os prefixos `/avaliar`, `/investigar`, `/casos`, `/buscar`, `/glossario`, `/api/casos` (o próprio caminho ou `prefixo/...`).
  - Proxy:
    - se `rotaDesativada`: `/api/...` responde `404 { erro: "Não encontrado." }` e as demais rotas redirecionam para `/`;
    - consulta `membros` com `select("org_id").eq("user_id", id).limit(1)` só quando o usuário está logado.

- [ ] **Step 1: Escrever os testes novos em `acesso.test.ts`**

```ts
const completo = { logado: true, emailConfirmado: true, termosAceitos: true };
expect(destinoDeAcesso({ ...completo, temOrganizacao: false }, "/")).toBe("/boas-vindas");
expect(destinoDeAcesso({ ...completo, temOrganizacao: false }, "/pacientes")).toBe("/boas-vindas");
expect(destinoDeAcesso({ ...completo, temOrganizacao: false }, "/boas-vindas")).toBeNull();
expect(destinoDeAcesso({ ...completo, temOrganizacao: true }, "/boas-vindas")).toBe("/");
expect(destinoDeAcesso({ ...completo, termosAceitos: false, temOrganizacao: false }, "/boas-vindas")).toBe("/termos?aceitar=1");
expect(destinoDeAcesso({ logado: false, emailConfirmado: false, termosAceitos: false, temOrganizacao: false }, "/boas-vindas")).toBe("/entrar");
expect(rotaDesativada("/casos")).toBe(true);
expect(rotaDesativada("/casos/abc")).toBe(true);
expect(rotaDesativada("/api/casos/parecidos")).toBe(true);
expect(rotaDesativada("/casosx")).toBe(false);
expect(rotaDesativada("/pacientes")).toBe(false);
```

Nos testes existentes de `destinoDeAcesso`, acrescente `temOrganizacao: true` aos estados, para que continuem afirmando o comportamento anterior.

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run tests/unit/acesso.test.ts`. Expected: FAIL.

- [ ] **Step 3: Implementar `acesso.ts`, o proxy e a limpeza listada em Files**

- [ ] **Step 4: Rodar a suíte inteira**

Run: `npx vitest run`
Expected: PASS. Os testes de componentes antigos que ainda existem (motor, avaliar-tela etc.) continuam passando, porque os arquivos ficam no repo.

- [ ] **Step 5: Commit**

```bash
git add -A src/lib/acesso.ts src/proxy.ts "src/app/(app)/layout.tsx" "src/app/(app)/Inicio.tsx" tests/unit/acesso.test.ts tests/unit/inicio.test.tsx e2e/fluxo.spec.ts e2e/offline.spec.ts
git commit -m "feat: exige organização no acesso e desativa as rotas de diagnóstico da v1"
```

---

### Task 4: Organização atual e pacientes — dados e server actions

**Files:**
- Create: `src/lib/organizacao.ts` (server-only)
- Create: `src/lib/pacientes.ts` (puro: esquema e telefone)
- Create: `src/app/boas-vindas/acoes.ts`
- Create: `src/app/(app)/pacientes/acoes.ts`
- Test: `tests/unit/telefone.test.ts`, `tests/unit/pacientes-esquema.test.ts`, `tests/unit/pacientes-acoes.test.ts`, `tests/unit/boas-vindas-acoes.test.ts`

**Interfaces:**
- Consumes: `criar_organizacao` e `pacientes` (Task 1); `Segmento`, `ehSegmento`, `rotulos` (Task 2).
- Produces:
  - `type Organizacao = { id: string; nome: string; segmento: Segmento; crefito: string | null; telefone: string | null; cidade: string | null }`.
  - `organizacaoAtual(): Promise<Organizacao | null>`, em `organizacao.ts`: primeiro vínculo do usuário por `criado_em`.
  - `exigirOrganizacao(): Promise<Organizacao>`: lança `"Sem organização."` se não houver.
  - `normalizarTelefoneBR(entrada: string): string | null`, em `pacientes.ts`.
  - `esquemaPaciente(segmento: Segmento)`: um `z.object` cujo tipo de saída é `DadosPaciente`. Campos: os da tabela, sem `id`, `org_id` nem datas; `consentimento: z.literal(true)` com a mensagem `"Registre o consentimento do paciente."`.
  - `type DadosPaciente = z.output<ReturnType<typeof esquemaPaciente>>`.
  - `type ResultadoAcao = { ok: true; id: string } | { ok: false; erros: Record<string, string> }`.
  - `criarOrganizacao(form: FormData): Promise<ResultadoAcao>`, em `boas-vindas/acoes.ts`: chama a RPC e faz `redirect("/")` no sucesso.
  - Em `(app)/pacientes/acoes.ts`:
    - `criarPaciente(form: FormData): Promise<ResultadoAcao>`: grava `consentimento_em = now()` e faz `redirect("/pacientes/{id}")`;
    - `atualizarPaciente(id: string, form: FormData): Promise<ResultadoAcao>`;
    - `arquivarPaciente(id: string): Promise<void>`;
    - `buscarPacientes(q: string, incluirArquivados = false): Promise<ResumoPaciente[]>`;
    - `obterPaciente(id: string): Promise<Paciente | null>`.
  - `type ResumoPaciente = { id: string; nome: string; telefone: string | null; bairro: string | null; ativo: boolean }`.
  - `type Paciente = DadosPaciente & { id: string; consentimento_em: string; criado_em: string }`.

Regras do esquema:
- `nome` aparado, 2–160 caracteres, com a mensagem `"Informe o nome."`.
- `telefone` opcional. Se vier preenchido, passa por `normalizarTelefoneBR`; se o resultado for `null`, a mensagem é `"Telefone com DDD, ex.: (11) 98765-4321."`.
- `cpf` opcional, apenas dígitos (11).
- `uf` em maiúsculas.
- Campos de texto vazios viram `null`.
- Quando `rotulos(segmento).enderecoObrigatorio`, `logradouro`, `numero`, `bairro` e `cidade` são obrigatórios. A mensagem fica no campo `logradouro`: `"Endereço é obrigatório para atendimento domiciliar."`.

- [ ] **Step 1: Escrever os testes**

```ts
// telefone.test.ts
expect(normalizarTelefoneBR("(11) 98765-4321")).toBe("5511987654321");
expect(normalizarTelefoneBR("+55 11 98765-4321")).toBe("5511987654321");
expect(normalizarTelefoneBR("11 3456-7890")).toBe("551134567890");
expect(normalizarTelefoneBR("011 98765-4321")).toBe("5511987654321");
expect(normalizarTelefoneBR("98765-4321")).toBeNull();
expect(normalizarTelefoneBR("")).toBeNull();
expect(normalizarTelefoneBR("00 98765-4321")).toBeNull(); // DDD inválido

// pacientes-esquema.test.ts
const base = { nome: "Lourdes Pereira", consentimento: true };
expect(esquemaPaciente("clinica").safeParse(base).success).toBe(true);
const r = esquemaPaciente("domiciliar").safeParse(base);
expect(r.success).toBe(false);
// a mensagem do endereço aparece em issues com path ["logradouro"]
expect(esquemaPaciente("domiciliar").safeParse({ ...base, logradouro: "R. Itapura", numero: "412", bairro: "Tatuapé", cidade: "São Paulo" }).success).toBe(true);
expect(esquemaPaciente("clinica").safeParse({ ...base, consentimento: false }).success).toBe(false);
expect(esquemaPaciente("clinica").parse({ ...base, telefone: "(11) 98765-4321", email: "" }).email).toBeNull();
```

`pacientes-acoes.test.ts` e `boas-vindas-acoes.test.ts` mockam `@/lib/supabase/servidor` e `next/navigation` (veja `tests/unit/convites.test.ts`):
- `criarPaciente` sem nome devolve `{ ok: false, erros: { nome: "Informe o nome." } }` e não chama `insert`.
- `criarPaciente` válido chama `insert` com `org_id` da organização atual, `telefone: "5511987654321"` e `consentimento_em` definido, e redireciona para `/pacientes/<id>`.
- `obterPaciente` de outra org (o Supabase devolve `data: null`) retorna `null`.
- `criarOrganizacao` com `segmento=academia` devolve `erros.segmento = "Escolha como você atende."`.
- Quando a RPC devolve erro `"Você já tem um consultório."`, `criarOrganizacao` faz `redirect("/")`, sem mostrar erro.

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run tests/unit/telefone.test.ts tests/unit/pacientes-esquema.test.ts tests/unit/pacientes-acoes.test.ts tests/unit/boas-vindas-acoes.test.ts`. Expected: FAIL.

- [ ] **Step 3: Implementar os quatro arquivos**

`normalizarTelefoneBR`:
1. Remova tudo o que não for dígito.
2. Retire o prefixo `55` quando sobrarem 12 ou 13 dígitos.
3. Retire o `0` inicial de tronco quando sobrarem 11 ou 12 dígitos.
4. Aceite só 10 ou 11 dígitos com DDD entre 11 e 99, sem o segundo dígito 0. Devolva `"55" + digitos`.

`buscarPacientes`: `ilike('nome', '%q%')` (escape `%` e `_` de `q`), `ativo = true` (salvo `incluirArquivados`), ordem por nome, `limit(100)`.

- [ ] **Step 4: Rodar e ver passar**

Run: o mesmo comando do Step 2. Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/lib/organizacao.ts src/lib/pacientes.ts src/app/boas-vindas/acoes.ts "src/app/(app)/pacientes/acoes.ts" tests/unit/telefone.test.ts tests/unit/pacientes-esquema.test.ts tests/unit/pacientes-acoes.test.ts tests/unit/boas-vindas-acoes.test.ts
git commit -m "feat: organização atual, esquema de paciente e server actions"
```

---

### Task 5: Identidade visual — fonte, tokens e logo

**Files:**
- Modify: `src/app/layout.tsx`: Manrope via `next/font/google`, aplicada no `<html>`; `metadata.description` passa a ser `"Agenda, prontuário e financeiro para fisioterapeutas."`; `themeColor` `#0f2a22`.
- Modify: `src/app/globals.css`: tokens dos mockups (`--tinta`, `--papel`, `--verde`, `--menta`, `--agua`, `--ambar`, `--ambar-bg`, `--cinza`, `--whats`) nos temas claro e escuro; `font-feature-settings: "tnum"` no body.
- Modify: `src/components/Logo.tsx`: símbolo novo, palavra "MeuFisio" peso 800.
- Create: `src/components/SimboloLogo.tsx`
- Modify: `public/icone.svg`, ícones do `src/app/manifest.ts` (`name: "MeuFisio"`, `description` igual à de cima)
- Test: `tests/unit/logo.test.tsx`

**Interfaces:**
- Produces:
  - `SimboloLogo({ tamanho }: { tamanho?: number })`: `<svg viewBox="0 0 64 64" role="img" aria-label="MeuFisio">` sobre o fundo tinta.
  - `Logo({ tamanho = 34, comPalavra = true })`.

O símbolo é o **A1 · M e F unidos**, escolhido pelo usuário em 30/11/2026. Copie os elementos do `<symbol id="logo-a1">` de `docs/superpowers/specs/mockups/gestao-logo-mf.html`: os três paths com o gradiente `userSpaceOnUse` (8,12 → 56,50, de `#3ee6a8` a `#1fb6d4`), o ponto de partida e o anel de chegada. Use `useId()` no id do gradiente, para não colidir quando houver duas logos na página. O `public/icone.svg` e os ícones do manifest usam o mesmo símbolo sobre um quadrado arredondado `#0f2a22`.

- [ ] **Step 1: Escrever `logo.test.tsx`**

Os testes verificam que `render(<Logo />)`:
- tem `getByRole("img", { name: "MeuFisio" })`;
- mostra o texto `"MeuFisio"`;
- com duas `<Logo />` na mesma árvore, não repete o id de gradiente: `document.querySelectorAll("linearGradient")` tem ids distintos.

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run tests/unit/logo.test.tsx`. Expected: FAIL.

- [ ] **Step 3: Implementar os arquivos listados**

- [ ] **Step 4: Rodar a suíte e o build**

Run: `npx vitest run`, depois `npm run build`. Expected: PASS e build sem erro.

- [ ] **Step 5: Commit**

```bash
git add src/app/layout.tsx src/app/globals.css src/components/Logo.tsx src/components/SimboloLogo.tsx public/icone.svg src/app/manifest.ts tests/unit/logo.test.tsx
git commit -m "feat: nova identidade visual (Manrope, tokens e logo)"
```

---

### Task 6: Navegação, Hoje, Mais e onboarding

**Files:**
- Modify: `src/components/NavInferior.tsx`
- Modify: `src/components/icones/Icone.tsx` (ícones novos `hoje`, `agenda`, `pacientes`, `mais`, `adicionar`, se não existirem; os paths SVG estão em `gestao-hoje.html`)
- Modify: `src/app/globals.css` (estilos da barra conforme `gestao-base.css` `.nav`: 5 colunas e botão central tinta/menta)
- Modify: `src/app/(app)/page.tsx` (vira a tela Hoje)
- Create: `src/app/(app)/agenda/page.tsx` (placeholder)
- Create: `src/app/(app)/mais/page.tsx`
- Create: `src/app/(app)/novo/page.tsx` (menu do botão +)
- Create: `src/app/boas-vindas/page.tsx` e `src/app/boas-vindas/FormBoasVindas.tsx`
- Test: `tests/unit/nav-inferior.test.tsx`, `tests/unit/boas-vindas-form.test.tsx`

**Interfaces:**
- Consumes: `rotulos`, `dataCurta` (Task 2); `organizacaoAtual`, `criarOrganizacao` (Task 4); `Logo` (Task 5).
- Produces:
  - `type AbaNav = "hoje" | "agenda" | "pacientes" | "mais"`.
  - `NavInferior({ ativa, rotuloPessoas = "Pacientes" }: { ativa?: AbaNav; rotuloPessoas?: string })`.
  - Links: Hoje `/`, Agenda `/agenda`, botão central `/novo` com `aria-label="Adicionar"`, Pacientes `/pacientes`, Mais `/mais`.

Conteúdo das telas:
- **`/boas-vindas`:**
  - título "Como você atende?";
  - três opções de rádio grandes, com `nome` e `descricao` de `rotulos` de cada segmento;
  - campos "Nome do consultório ou estúdio" (obrigatório), "CREFITO", "Telefone" e "Cidade";
  - botão "Começar a usar".
  - Erros aparecem por campo (`role="alert"`). O form usa `useActionState` com `criarOrganizacao`.
- **Hoje (`/`):**
  - dentro de `Suspense` + `connection()`;
  - cabeçalho com `dataCurta(new Date())` e o nome da organização;
  - estado vazio: "Nenhum atendimento hoje." e o botão "Cadastrar {pessoa.singular}" para `/pacientes/novo`;
  - um bloco com o total de {pessoa.plural} ativos (count), com link para `/pacientes`.
- **`/agenda`:** título "Agenda" e o texto "A agenda chega na próxima etapa." Some na Fase 2.
- **`/mais`:**
  - lista de links: Financeiro, Exercícios, Avaliações e Relatórios, cada um com a etiqueta `EmBreve`;
  - "Perfil e tema" para `/perfil`;
  - links de admin quando o papel é admin, reaproveitando a lógica de `perfil/page.tsx`.
- **`/novo`:** "Novo {pessoa.singular}" para `/pacientes/novo`. "Novo atendimento", "Lançamento" e "Ditar evolução" aparecem com `EmBreve` e sem link.
- O `perfil/page.tsx` existente passa `ativa="mais"`.

- [ ] **Step 1: Escrever os testes**

```tsx
// nav-inferior.test.tsx
render(<NavInferior ativa="pacientes" rotuloPessoas="Alunos" />);
expect(screen.getByRole("link", { name: /Alunos/ })).toHaveAttribute("aria-current", "page");
expect(screen.getByRole("link", { name: "Adicionar" })).toHaveAttribute("href", "/novo");
expect(screen.getAllByRole("link").map((a) => a.getAttribute("href"))).toEqual(["/", "/agenda", "/novo", "/pacientes", "/mais"]);

// boas-vindas-form.test.tsx (mock de ./acoes, como nos outros testes de form)
// escolher "Estúdio de Pilates", preencher o nome, clicar em "Começar a usar"
// → criarOrganizacao chamada com FormData contendo segmento=pilates e nome
// → resposta { ok:false, erros:{ nome:"Informe o nome do consultório." } } aparece em role=alert
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run tests/unit/nav-inferior.test.tsx tests/unit/boas-vindas-form.test.tsx`. Expected: FAIL.

- [ ] **Step 3: Implementar as telas e componentes listados**

- [ ] **Step 4: Rodar a suíte e o build**

Run: `npx vitest run`, depois `npm run build`. Expected: PASS e build sem erro. Corrija qualquer outro uso de `AbaNav` antigo (`"inicio"`, `"buscar"`, `"casos"`, `"perfil"`) apontado pelo TypeScript.

- [ ] **Step 5: Commit**

```bash
git add -A src/components src/app tests/unit/nav-inferior.test.tsx tests/unit/boas-vindas-form.test.tsx
git commit -m "feat: nova navegação, tela Hoje, Mais e onboarding do consultório"
```

---

### Task 7: Telas de pacientes

**Files:**
- Create: `src/app/(app)/pacientes/page.tsx` (lista e busca)
- Create: `src/app/(app)/pacientes/BuscaPacientes.tsx` (client: campo que atualiza `?q=` com debounce de 250 ms)
- Create: `src/app/(app)/pacientes/novo/page.tsx`
- Create: `src/app/(app)/pacientes/FormPaciente.tsx` (client; usado em novo e editar)
- Create: `src/app/(app)/pacientes/[id]/page.tsx` (ficha)
- Create: `src/app/(app)/pacientes/[id]/editar/page.tsx`
- Test: `tests/unit/form-paciente.test.tsx`

**Interfaces:**
- Consumes: `buscarPacientes`, `obterPaciente`, `criarPaciente`, `atualizarPaciente`, `arquivarPaciente` (Task 4); `rotulos`, `idadeEm` (Task 2); `NavInferior` (Task 6).
- Produces: `FormPaciente({ segmento, inicial, acao }: { segmento: Segmento; inicial?: Partial<DadosPaciente>; acao: (form: FormData) => Promise<ResultadoAcao> })`.

Comportamento:
- **Lista:**
  - título com `pessoa.plural` capitalizado ("Pacientes" ou "Alunos");
  - cada item mostra avatar com iniciais, nome, bairro e telefone formatado `(11) 98765-4321`;
  - sem resultados para a busca: "Nenhum {pessoa.singular} encontrado para "{q}"." e o botão "Cadastrar {pessoa.singular}";
  - lista vazia sem busca: "Cadastre seu primeiro {pessoa.singular}." e o mesmo botão.
- **Form:**
  - seções Identificação, Contato, Endereço, Saúde e Consentimento;
  - os campos de endereço aparecem primeiro quando `enderecoObrigatorio`;
  - o checkbox de consentimento tem o texto "{Nome} autorizou o registro dos seus dados de saúde para o atendimento (LGPD).";
  - botão "Cadastrar {pessoa.singular}" (novo) ou "Salvar alterações" (editar);
  - erros por campo com `role="alert"` e `aria-describedby`.
- **Ficha `[id]`:**
  - `obterPaciente` devolve null: `notFound()`;
  - cabeçalho com nome, idade (`idadeEm`) e queixa principal;
  - botões "WhatsApp" (`https://wa.me/{telefone}` quando houver telefone; o texto pronto chega na Fase 2), "Ir" (quando houver endereço: `https://www.google.com/maps/dir/?api=1&destination=` + endereço codificado) e "Editar";
  - abas Resumo (contato, endereço, saúde e data do consentimento), Agenda, Prontuário, Avaliações, Exercícios e Financeiro; as cinco últimas mostram "Disponível em breve.";
  - botão "Arquivar {pessoa.singular}" com confirmação nativa.

- [ ] **Step 1: Escrever `form-paciente.test.tsx`**

- Com `segmento="domiciliar"`, o campo "Logradouro" aparece antes de "Telefone" na ordem do DOM.
- O label do botão é "Cadastrar paciente" para clínica e "Cadastrar aluno" para pilates.
- Quando a `acao` mockada devolve `{ ok:false, erros:{ logradouro:"Endereço é obrigatório para atendimento domiciliar." } }`, a mensagem aparece em `role=alert` e o input "Logradouro" tem `aria-invalid="true"`.
- O `FormData` enviado contém `consentimento=on` quando o checkbox está marcado.

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run tests/unit/form-paciente.test.tsx`. Expected: FAIL.

- [ ] **Step 3: Implementar as telas**

- [ ] **Step 4: Rodar a suíte e o build**

Run: `npx vitest run`, depois `npm run build`. Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add "src/app/(app)/pacientes" tests/unit/form-paciente.test.tsx
git commit -m "feat: lista, busca, cadastro e ficha de pacientes"
```

---

### Task 8: E2E da fundação

**Files:**
- Create: `e2e/fundacao.spec.ts`
- Modify: `e2e/acesso.spec.ts`: o teste "com link de convite ... cai em /" passa a esperar `/boas-vindas`.

**Interfaces:**
- Consumes: todas as telas das Tasks 3 a 7.

- [ ] **Step 1: Escrever `fundacao.spec.ts`**

Use o mesmo `beforeAll` e `afterAll` de `acesso.spec.ts` (skip sem `E2E_SUPABASE=1`, limpeza dos e-mails e convites criados). A limpeza também apaga as organizações dos usuários criados, nesta ordem e com service role: `auditoria`, `pacientes`, `membros`, `organizacoes`. O fluxo:
1. Cria um convite, cadastra pelo link e aceita os termos. A URL fica em `/boas-vindas`.
2. Clicar em "Começar a usar" sem nome mostra "Informe o nome do consultório.".
3. Escolhe "Fisioterapia domiciliar", preenche "Fisio Teste", clica em "Começar a usar" e cai em `/`, que mostra "Nenhum atendimento hoje.".
4. Abre `/pacientes/novo`. Sem endereço, a tentativa mostra "Endereço é obrigatório para atendimento domiciliar.".
5. Preenche nome "Lourdes Pereira", telefone "(11) 98765-4321", endereço e consentimento, e cadastra. A ficha mostra "Lourdes Pereira", e o link WhatsApp tem `href` `https://wa.me/5511987654321`.
6. Em `/pacientes`, buscar "lour" lista Lourdes e buscar "zzz" mostra o estado vazio.
7. Abrir `/casos` redireciona para `/`.
8. Abrir `/boas-vindas` de novo redireciona para `/`.

- [ ] **Step 2: Rodar**

Run (PowerShell): `$env:E2E_SUPABASE="1"; $env:E2E_PORTA="3100"; npx playwright test`
Expected: `fundacao.spec.ts` e `acesso.spec.ts` passam.

- [ ] **Step 3: Lint e commit**

Run: `npm run lint`. Expected: sem erros.

```bash
git add e2e/fundacao.spec.ts e2e/acesso.spec.ts
git commit -m "test(e2e): onboarding, cadastro e busca de pacientes"
```

---

## Próximas fases (planos separados, escritos ao fim de cada fase)

| Plano | Conteúdo (spec §) |
|---|---|
| Fase 2 | Agenda, recorrência, pacotes, turmas, WhatsApp por link, `/c/[token]`, tela Hoje com trajeto e pendências (§4.1–4.3) |
| Fase 3 | Prontuário, ditado, STT (ElevenLabs Scribe recomendado, atrás de `src/lib/ia/transcricao.ts`), Claude, cota (§4.5) |
| Fase 4 | Financeiro (§4.6) |
| Fase 5 | Avaliações e `/q/[token]` (§4.7) |
| Fase 6 | Exercícios e `/p/[token]` (§4.8) |
| Fase 7 | Relatório PDF (§4.9); reescrita de `privacidade` e `termos` (§7) antes de abrir o cadastro |
