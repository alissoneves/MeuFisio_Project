# MeuFisio 2.0 — Fase 2: Agenda e WhatsApp — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** O profissional agenda atendimentos (inclusive recorrentes), vê o dia como trajeto na tela Hoje e a agenda em dia, semana e mês, avisa o paciente pelo WhatsApp com mensagem pronta (modelos editáveis) e o paciente confirma por um link público.

**Architecture:** Tabelas `atendimentos`, `modelos_mensagem`, `mensagens_enviadas` e `links_publicos` com RLS por `is_membro`. Lógica de datas, recorrência, conflitos e mensagens em módulos puros e testados (`src/lib/agenda.ts`, `src/lib/whatsapp.ts`, `src/lib/links.ts`). Server actions seguem o padrão da Fase 1 (zod, `exigirOrganizacao`, `ResultadoAcao`). O link `/c/[token]` é público: o banco guarda só o hash do token e a rota lê com o client admin, sem abrir nada para `anon`.

**Tech Stack:** Next.js 16 (cacheComponents), React 19, Supabase (Postgres + RLS + pgTAP), zod 4, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-11-30-meufisio-gestao-design.md` §4.1, §4.2, §4.3, §5. Mockups: `docs/superpowers/specs/mockups/gestao-hoje.html`, `gestao-agenda.html`, `gestao-paciente.html` (tela de confirmação). Fase anterior: `2026-11-30-meufisio-gestao-fase1-fundacao.md` (convenções, helpers e rulings).

## Fora desta fase (decidido; registrar no ledger na Task 1)

- **Pacotes e baixa de sessão, e o lançamento a receber ao marcar "realizado":** ficam na Fase 4 (financeiro). Aqui o `valor` do atendimento só é gravado e exibido.
- **Turmas do Pilates** (horário fixo, capacidade, reposição): fase própria, logo depois desta. Aqui o Pilates agenda aulas individuais (tipo "aula").
- **Arrastar para remarcar no desktop:** remarcar é editar data e hora.
- **Distância e tempo entre visitas no trajeto:** exigem coordenadas e rota; o cadastro não coleta lat/lng. O trajeto mostra as paradas na ordem, com os botões Maps e Waze.
- **Lembretes automáticos:** continua o envio manual por link `wa.me` (spec §4.3).

## Global Constraints

- Mesmas restrições da Fase 1: ler o guia do Next em `node_modules/next/dist/docs/` antes de rota, action ou layout; dados do usuário só em `<Suspense>` + `connection()`; nunca imprimir `SUPABASE_DB_URL` nem chaves; Vitest pelo wrapper PowerShell (`C:\` maiúsculo); E2E com `E2E_SUPABASE=1 E2E_PORTA=3100`, subindo `next start` antes; textos em português, voz ativa, sentence case; nada de emoji nem símbolos pictográficos em `src/` (há um teste que quebra: use `Icone`).
- **Fuso:** todo horário exibido e todo "hoje" usa `America/Sao_Paulo`. O Brasil não tem horário de verão: o deslocamento fixo é `-03:00`. Banco guarda `timestamptz`.
- Toda tabela nova: `id uuid default gen_random_uuid()`, `org_id`, `criado_em`, RLS com `public.is_membro(org_id)`, trilha `auditar()` onde houver dado do paciente.
- Valores do domínio, exatos:
  - status: `agendado | confirmado | realizado | faltou | cancelado`;
  - tipo: `avaliacao | sessao | retorno | aula`;
  - local: `consultorio | domicilio | online`;
  - duração: 5 a 480 minutos, padrão 50;
  - tipos de mensagem: `confirmacao | lembrete | remarcacao | cobranca | exercicios | questionario | relatorio | a_caminho`.
- Variáveis dos modelos: `{nome}`, `{primeiro_nome}`, `{data}`, `{hora}`, `{endereco}`, `{profissional}`, `{valor}`, `{link}`.
- Token do link público: 32 bytes aleatórios em base64url; no banco, só o hash SHA-256 em hex; expira 24 h depois do **fim** do atendimento (spec: "24 h depois do horário").
- Tela pública do paciente: só o primeiro nome, a data, a hora e o nome do profissional. Nada clínico, nenhum endereço.
- Cores de status (dos mockups): agendado neutro, confirmado `--verde` claro, realizado `--verde` cheio, faltou `--ambar`, cancelado `--cinza` riscado.

## Review Focus

- **Virada de dia em UTC:** atendimento às 23:30 de São Paulo aparece no dia certo, e às 22:00 de São Paulo o "hoje" ainda é o mesmo dia. Coberto na Task 2 (datas) e na Task 5 (consultas por dia).
- **Recorrência:** poucos dias marcados, data final antes da primeira data, e série enorme (ex.: todos os dias por 5 anos) não podem criar centenas de linhas nem travar; limite de 60 ocorrências com mensagem clara. Task 2 e Task 5.
- **Link de confirmação:** token inexistente, expirado, de atendimento cancelado/realizado e token reenviado (replay) respondem "Link inválido ou expirado." sem revelar dados; confirmar duas vezes é inofensivo. Task 4.
- **Conflito de horário:** atendimentos colados (um termina quando o outro começa) não conflitam; cancelados são ignorados; o aviso nunca bloqueia. Task 2 e Task 5.
- **Paciente de outra organização** num atendimento (por id forjado) é recusado no banco e na action. Task 1 e Task 5.
- **Paciente sem telefone:** botões do WhatsApp aparecem desabilitados com a explicação, em vez de abrir um link quebrado. Task 6.

---

### Task 1: Banco — atendimentos, modelos, mensagens e links públicos

**Files:**
- Create: `supabase/migrations/0009_agenda.sql`
- Create: `supabase/tests/agenda.test.sql`

**Interfaces:**
- Produces (SQL):
  - `public.atendimentos(id, org_id, paciente_id, profissional_id, inicio timestamptz, duracao_min int, tipo, local, endereco text, status, valor numeric(10,2), recorrencia_id uuid, observacoes text, remarcacao_pedida_em timestamptz, criado_em, atualizado_em)`:
    - `paciente_id` referencia `pacientes` (`on delete restrict`); `profissional_id` referencia `auth.users` (`on delete set null`);
    - checks com os valores exatos das Global Constraints; `valor >= 0`; `duracao_min between 5 and 480`;
    - índice `(org_id, inicio)`; triggers `tocar_atualizado_em` e `auditar`.
  - `public.modelos_mensagem(org_id, tipo, texto, atualizado_em)` com pk `(org_id, tipo)` e `texto` de 1 a 1000 caracteres.
  - `public.mensagens_enviadas(id, org_id, paciente_id, atendimento_id null, tipo, user_id, enviada_em)`.
  - `public.links_publicos(token_hash text pk, org_id, tipo text check ('c'), alvo_id uuid, expira_em timestamptz, criado_em)`.
- RLS:
  - `atendimentos`: select, insert e update por `is_membro(org_id)`; insert e update exigem também que `paciente_id` pertença à mesma `org_id`; sem delete; `revoke update` de `authenticated` e `grant update` só em `inicio, duracao_min, tipo, local, endereco, status, valor, observacoes, remarcacao_pedida_em, profissional_id`.
  - `modelos_mensagem`: select, insert, update e delete por `is_membro(org_id)`.
  - `mensagens_enviadas`: select e insert por `is_membro(org_id)`; sem update nem delete.
  - `links_publicos`: select e insert por `is_membro(org_id)` (o alvo precisa ser da mesma organização: `exists` em `atendimentos`); sem update nem delete; `anon` sem acesso a nenhuma das quatro tabelas.

- [ ] **Step 1: Escrever `supabase/tests/agenda.test.sql`** (mesma estrutura de `organizacoes.test.sql`: dois usuários, `criar_organizacao` para cada, `set local role authenticated`, plan fixo). Asserções:
  - membro cria paciente e atendimento na própria org (`lives_ok`);
  - atendimento com `paciente_id` de outra organização falha (`throws_ok 42501`);
  - `status = 'finalizado'` falha (`23514`); `duracao_min = 0` falha (`23514`);
  - membro altera `status` (`lives_ok`); alterar `org_id` ou `criado_em` falha (`42501`);
  - usuário 2 não vê atendimentos do 1 (`count = 0`) e não altera nenhum (função `pg_temp` que devolve linhas afetadas, como no teste de organizações);
  - delete em `atendimentos` é recusado (`42501`);
  - modelo de mensagem: membro faz upsert; usuário 2 não vê o modelo do 1; `texto` vazio falha (`23514`);
  - `mensagens_enviadas`: insert do membro funciona; update falha (`42501`);
  - `links_publicos`: insert para atendimento da própria org funciona; para atendimento de outra org falha; `set local role anon` e `select` em `atendimentos` e `links_publicos` falham com `42501`.
- [ ] **Step 2: Rodar e ver falhar** — Run: `npm run test:db -- agenda.test.sql`. Expected: ERRO, tabela `atendimentos` não existe.
- [ ] **Step 3: Escrever `0009_agenda.sql`** conforme as Interfaces acima (policies com `with check` de mesma organização do paciente via `exists (select 1 from public.pacientes p where p.id = paciente_id and p.org_id = atendimentos.org_id)`).
- [ ] **Step 4: Aplicar e rodar tudo** — Run: `npm run db:push`, depois `npm run test:db`. Expected: todos os arquivos `ok` (`cadastro`, `organizacoes`, `parecidos`, `rls`, `agenda`).
- [ ] **Step 5: Ledger e commit** — registrar no ledger a linha `Fase 2: fora desta fase: pacotes/lançamento, turmas, arrastar, distância no trajeto` e commitar `feat(db): atendimentos, modelos de mensagem, mensagens enviadas e links públicos`.

---

### Task 2: Datas e regras da agenda (puro)

**Files:**
- Create: `src/lib/agenda.ts`
- Test: `tests/unit/agenda.test.ts`

**Interfaces:**
- Consumes: `Segmento`, `rotulos` de `@/lib/segmento`.
- Produces (`agenda.ts`):
  - tipos e listas: `StatusAtendimento`, `TipoAtendimento`, `LocalAtendimento`, `STATUS`, `TIPOS`, `LOCAIS`, `ehStatus(v: unknown): v is StatusAtendimento`.
  - `rotuloStatus(s): string` → "Agendado", "Confirmado", "Realizado", "Faltou", "Cancelado".
  - `rotuloTipo(t: TipoAtendimento, seg: Segmento): string` → avaliação "Avaliação", retorno "Retorno", aula "Aula"; sessão vira a unidade do segmento capitalizada ("Visita", "Sessão").
  - `rotuloLocal(l: LocalAtendimento, seg: Segmento): string` → "No consultório" (no Pilates, "No estúdio"), "No domicílio", "Online".
  - `hojeSP(agora: Date): string` — `YYYY-MM-DD` em São Paulo.
  - `dataDoInstante(d: Date): string` e `horaCurta(d: Date): string` ("09:30"), ambos em São Paulo.
  - `paraInstante(data: string, hora: string): Date` — interpreta como horário de São Paulo (`-03:00`).
  - `limitesDoDia(data: string): { inicio: Date; fim: Date }` — `[00:00, 00:00 do dia seguinte)` em São Paulo.
  - `somarDias(data: string, n: number): string`; `semanaDe(data: string): string[]` (7 datas, segunda a domingo); `mesDe(data: string): { primeiro: string; ultimo: string }`.
  - `type Janela = { inicio: Date; duracaoMin: number }`; `conflitosCom(novo: Janela, existentes: (Janela & { id: string; status: StatusAtendimento })[]): string[]` → ids em conflito; ignora `cancelado`; atendimentos colados não conflitam.
  - `gerarOcorrencias(primeiro: Date, diasSemana: number[], ate: string, limite = 60): { datas: Date[]; truncado: boolean }` — `diasSemana` com 0 = domingo a 6 = sábado (em São Paulo); mantém a hora do dia de `primeiro`; inclui o dia de `primeiro` só se o dia da semana dele estiver marcado; ordenado; `truncado` verdadeiro se passou do limite.
  - `podeMudarStatus(de: StatusAtendimento, para: StatusAtendimento): boolean` — de `agendado` ou `confirmado` para qualquer outro status; de `faltou` e `cancelado` só de volta para `agendado`; `realizado` é final.

- [ ] **Step 1: Escrever os testes** com as asserções:
  - `hojeSP(new Date("2026-12-01T01:30:00Z"))` é `"2026-11-30"` e `hojeSP(new Date("2026-12-01T03:00:00Z"))` é `"2026-12-01"`.
  - `paraInstante("2026-11-30", "23:30").toISOString()` é `"2026-12-01T02:30:00.000Z"`; `dataDoInstante` desse instante é `"2026-11-30"` e `horaCurta` é `"23:30"`.
  - `limitesDoDia("2026-11-30")` vai de `2026-11-30T03:00:00.000Z` a `2026-12-01T03:00:00.000Z`.
  - `semanaDe("2026-11-30")` começa em `"2026-11-30"` (segunda) e termina em `"2026-12-06"`; `semanaDe("2026-12-06")` devolve a mesma semana; `somarDias("2026-12-31", 1)` é `"2027-01-01"`; `mesDe("2026-02-10")` é `{ primeiro: "2026-02-01", ultimo: "2026-02-28" }`.
  - `conflitosCom`: sobreposição parcial conflita; 09:00 + 50 min e outro às 09:50 não conflita; um `cancelado` sobreposto é ignorado.
  - `gerarOcorrencias`: terças e quintas a partir de uma terça às 10:00 até duas semanas depois → 5 datas, todas às 10:00 de São Paulo; `ate` anterior ao primeiro dia → lista vazia; `diasSemana` vazio → lista vazia; terça a domingo todos os dias por 5 anos → `datas.length === 60` e `truncado === true`.
  - `podeMudarStatus`: `agendado→confirmado` verdadeiro; `realizado→agendado` falso; `cancelado→agendado` verdadeiro; `cancelado→realizado` falso; `faltou→faltou` falso.
  - rótulos: `rotuloTipo("sessao","domiciliar")` é "Visita"; `rotuloLocal("consultorio","pilates")` é "No estúdio".
- [ ] **Step 2: Rodar e ver falhar** — Run (wrapper PowerShell): `npx vitest run tests/unit/agenda.test.ts`. Expected: FAIL, módulo inexistente.
- [ ] **Step 3: Implementar `src/lib/agenda.ts`.** Para o dia da semana em São Paulo, derive de `dataDoInstante` com `Date.UTC` e `getUTCDay`; evite `getDay` (depende do fuso da máquina).
- [ ] **Step 4: Rodar e ver passar** — o mesmo comando. Expected: PASS.
- [ ] **Step 5: Commit** — `feat: datas, recorrência e conflitos da agenda`.

---

### Task 3: Mensagens de WhatsApp (puro)

**Files:**
- Create: `src/lib/whatsapp.ts`
- Test: `tests/unit/whatsapp.test.ts`

**Interfaces:**
- Produces:
  - `type TipoMensagem` e `TIPOS_MENSAGEM: readonly TipoMensagem[]` (valores das Global Constraints); `rotuloMensagem(t): string` ("Confirmação", "Lembrete", "Remarcação", "Cobrança", "Exercícios", "Questionário", "Relatório", "Estou a caminho").
  - `MODELOS_PADRAO: Record<TipoMensagem, string>` — textos em português, voz do profissional, usando as variáveis; `confirmacao` e `lembrete` incluem `{link}`; `a_caminho` é "Olá, {primeiro_nome}! Estou a caminho, chego em breve."
  - `VARIAVEIS: readonly string[]` (as oito).
  - `type Variaveis = Partial<Record<"nome" | "primeiro_nome" | "data" | "hora" | "endereco" | "profissional" | "valor" | "link", string>>`.
  - `renderizarModelo(texto: string, vars: Variaveis): string` — substitui `{variável}` conhecida pelo valor; variável conhecida sem valor vira vazio e os espaços duplos resultantes são colapsados; `{desconhecida}` fica como está.
  - `urlWhatsAppComTexto(telefone: string, texto: string): string` → `https://wa.me/<telefone>?text=<encodeURIComponent(texto)>`.
  - `primeiroNome(nome: string): string`.
  - `descreverData(data: string): string` — "terça, 1 de dezembro" a partir de `YYYY-MM-DD`.
  - `valorEmReais(v: number): string` → "R$ 120,00".

- [ ] **Step 1: Escrever os testes:**
  - `renderizarModelo("Olá, {primeiro_nome}! Sua visita é {data} às {hora}.", {...})` devolve o texto preenchido.
  - variável sem valor: `renderizarModelo("Oi {nome}, endereço: {endereco}.", { nome: "Ana" })` → `"Oi Ana, endereço: ."`.
  - variável desconhecida permanece: `"{xyz}"` continua `"{xyz}"`.
  - cada modelo de `MODELOS_PADRAO` só contém variáveis de `VARIAVEIS` (regex `\{(\w+)\}`).
  - `urlWhatsAppComTexto("5511987654321", "Olá & tudo bem?")` → `"https://wa.me/5511987654321?text=Ol%C3%A1%20%26%20tudo%20bem%3F"`.
  - `primeiroNome("  Lourdes Maria Pereira ")` → `"Lourdes"`; `descreverData("2026-12-01")` → `"terça, 1 de dezembro"`; `valorEmReais(120)` → `"R$ 120,00"` (aceite o espaço comum ou o não separável: normalize com `.replace(/\s/g, " ")` no teste).
- [ ] **Step 2: Rodar e ver falhar.**
- [ ] **Step 3: Implementar** `src/lib/whatsapp.ts` (formatação com `Intl`, fuso São Paulo para `descreverData` via `Date.UTC` ao meio-dia).
- [ ] **Step 4: Rodar e ver passar.**
- [ ] **Step 5: Commit** — `feat: modelos e links de mensagem do WhatsApp`.

---

### Task 4: Link público de confirmação

**Files:**
- Create: `src/lib/links.ts` (puro)
- Create: `src/lib/links-servidor.ts` (server-only: gerar e validar)
- Create: `src/app/c/[token]/page.tsx`, `src/app/c/[token]/acoes.ts`, `src/app/c/[token]/BotoesConfirmacao.tsx`
- Modify: `src/lib/acesso.ts` (`/c` entra em `ROTAS_PUBLICAS`)
- Test: `tests/unit/links.test.ts`, `tests/unit/confirmacao-acoes.test.ts`, `tests/unit/acesso.test.ts` (ampliar)

**Interfaces:**
- Produces:
  - `links.ts`: `gerarToken(): string` (32 bytes, base64url, sem `=`); `hashToken(token: string): string` (SHA-256 em hex, `node:crypto`); `expiraConfirmacao(inicio: Date, duracaoMin: number): Date` (fim + 24 h).
  - `links-servidor.ts`: `criarLinkConfirmacao(atendimentoId: string): Promise<string>` — exige organização, lê o atendimento pelo client do usuário (RLS), grava `links_publicos` com `tipo = 'c'`, devolve o caminho `/c/<token>`; recusa atendimento `cancelado` ou `realizado` com `Error("Atendimento não aceita confirmação.")`.
  - `buscarPorToken(token: string): Promise<{ atendimentoId: string; orgId: string; primeiroNome: string; inicio: Date; duracaoMin: number; status: StatusAtendimento; profissional: string } | null>` — client admin; `null` se o hash não existe, o link expirou ou o status não é `agendado`/`confirmado`.
  - `acoes.ts` (server actions, sem login): `confirmarPresenca(token: string): Promise<"ok" | "invalido">` (status vira `confirmado`; idempotente) e `pedirRemarcacao(token: string): Promise<"ok" | "invalido">` (grava `remarcacao_pedida_em = now()`, status continua). Ambas usam `buscarPorToken`; nunca confiam em id vindo do cliente.
  - Página `/c/[token]`: com token válido, mostra "Olá, {primeiroNome}! Confirma sua {rótulo da unidade} de {data} às {hora}?" (data por `descreverData`), o nome do profissional e os botões "Confirmar" e "Preciso remarcar"; depois de agir, mostra "Presença confirmada." ou "{profissional} recebeu o aviso e vai combinar outro horário com você."; com token inválido, mostra só "Link inválido ou expirado." (mesmo HTML para inexistente, expirado e cancelado). Sem `NavApp` e sem `CabecalhoApp`; usa `Logo` pequeno.

- [ ] **Step 1: Escrever os testes:**
  - `links.test.ts`: `gerarToken()` tem 43 caracteres (`/^[A-Za-z0-9_-]{43}$/`), 1000 tokens são distintos; `hashToken("abc")` é `"ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"`; `expiraConfirmacao(new Date("2026-12-01T12:30:00Z"), 50)` é `2026-12-02T13:20:00.000Z`.
  - `confirmacao-acoes.test.ts` (mock de `@/lib/supabase/admin`): `confirmarPresenca` com token válido faz `update` com `status: "confirmado"` filtrando pelo `id` do atendimento achado pelo hash (nunca por id do cliente) e devolve `"ok"`; token inexistente devolve `"invalido"` sem `update`; link expirado devolve `"invalido"`; confirmar de novo (status já `confirmado`) devolve `"ok"` sem erro; atendimento `cancelado` devolve `"invalido"`; `pedirRemarcacao` grava `remarcacao_pedida_em` e não muda o status.
  - `acesso.test.ts`: `destinoDeAcesso` com usuário anônimo em `/c/abc` devolve `null`; logado completo sem organização em `/c/abc` também `null` (rota pública não redireciona).
- [ ] **Step 2: Rodar e ver falhar.**
- [ ] **Step 3: Implementar** `links.ts`, `links-servidor.ts`, `acoes.ts`, a página e `BotoesConfirmacao.tsx` (client; chama as actions e troca a tela de estado), e o ajuste de `acesso.ts` (e do `matcher` do proxy, se ele impedir `/c`).
- [ ] **Step 4: Rodar e ver passar** — o conjunto da task e depois `npx vitest run` inteiro. Expected: PASS.
- [ ] **Step 5: Commit** — `feat: link público de confirmação do atendimento`.

---

### Task 5: Atendimentos — esquema, actions e consultas

**Files:**
- Create: `src/lib/atendimentos.ts` (puro: esquema zod e tipos)
- Create: `src/app/(app)/agenda/acoes.ts` (server actions e consultas)
- Test: `tests/unit/atendimentos-esquema.test.ts`, `tests/unit/agenda-acoes.test.ts`

**Interfaces:**
- Consumes: `agenda.ts` (Task 2), `ResultadoAcao`, `errosPorCampo` e `exigirOrganizacao` (Fase 1).
- Produces (`atendimentos.ts`):
  - `type Atendimento = { id: string; paciente_id: string; inicio: string; duracao_min: number; tipo: TipoAtendimento; local: LocalAtendimento; endereco: string | null; status: StatusAtendimento; valor: number | null; observacoes: string | null; remarcacao_pedida_em: string | null; recorrencia_id: string | null }`.
  - `type AtendimentoComPaciente = Atendimento & { paciente: { id: string; nome: string; telefone: string | null; logradouro: string | null; numero: string | null; bairro: string | null; cidade: string | null; uf: string | null } }`.
  - `esquemaAtendimento()` — `z.object` com: `paciente_id` (uuid, "Escolha o paciente."), `data` (`YYYY-MM-DD` válido, "Informe a data."), `hora` (`HH:MM`, "Informe a hora."), `duracao_min` (inteiro 5–480, padrão 50, "Duração entre 5 e 480 minutos."), `tipo`, `local`, `endereco` (opcional), `valor` (opcional; aceita "120", "120,50"; vazio vira `null`; negativo é erro "Valor inválido."), `observacoes` (opcional, até 1000), `repetir` (checkbox), `dias` (lista de 0–6, obrigatória se `repetir`, "Marque os dias da semana."), `ate` (data, obrigatória se `repetir`, "Informe até quando repetir.", e não pode ser anterior a `data`: "A data final é anterior ao primeiro atendimento."), `ignorar_conflito` (checkbox).
  - `dadosDoFormularioAtendimento(form: FormData): Record<string, unknown>` — lê `dias` com `form.getAll`, checkboxes `"on"` viram booleanos.
- Produces (`acoes.ts`, todas exigem organização):
  - `criarAtendimento(form: FormData): Promise<ResultadoAcao | { ok: false; erros: Record<string, string>; conflitos: { id: string; hora: string; nome: string }[] }>`:
    - gera as datas (única ou `gerarOcorrencias`); se houver mais que o limite, devolve `erros._form = "A série passa de 60 atendimentos. Escolha uma data final mais próxima."`;
    - o endereço padrão no local `domicilio` é o do paciente (`enderecoCompleto`), se o campo vier vazio; em `domicilio` sem endereço nenhum, erro em `endereco`: "Informe o endereço da visita.";
    - confere conflitos contra os atendimentos do dia de cada ocorrência (mesma organização e mesmo profissional); se houver e `ignorar_conflito` não estiver marcado, devolve `{ ok: false, erros: { _conflito: "..." }, conflitos }` sem gravar nada;
    - todas as linhas de uma série dividem o mesmo `recorrencia_id` (uuid gerado na action); grava com `profissional_id = auth.uid()`; vai para `/agenda?d=<data do primeiro>` por `redirect`.
  - `mudarStatus(id: string, status: StatusAtendimento): Promise<{ ok: boolean; erro?: string }>` — respeita `podeMudarStatus` (lê o status atual); mudar para `agendado` limpa `remarcacao_pedida_em`.
  - `remarcarAtendimento(id: string, form: FormData): Promise<ResultadoAcao>` — campos `data`, `hora`; volta o status para `agendado`; limpa `remarcacao_pedida_em`; avisa conflito como a criação.
  - `registrarMensagem(pacienteId: string, atendimentoId: string | null, tipo: TipoMensagem): Promise<void>`.
  - Consultas: `atendimentosDoPeriodo(deData: string, ateData: string): Promise<AtendimentoComPaciente[]>` (de `limitesDoDia(deData).inicio` até `limitesDoDia(ateData).fim`, ordenado por `inicio`); `obterAtendimento(id: string): Promise<AtendimentoComPaciente | null>`; `atendimentosDoPaciente(pacienteId: string): Promise<Atendimento[]>` (mais recentes primeiro, limite 50); `mensagensDoAtendimento(id: string): Promise<{ tipo: TipoMensagem; enviada_em: string }[]>`.

- [ ] **Step 1: Escrever os testes:**
  - `atendimentos-esquema.test.ts`: data, hora e paciente obrigatórios com as mensagens exatas; duração 4 e 481 recusadas; valor `"120,50"` vira `120.5`, `""` vira `null`, `"-1"` é recusado; `repetir` sem dias e sem `ate` devolve as duas mensagens; `ate` anterior à `data` devolve a mensagem de data final; sem `repetir`, `dias` e `ate` são ignorados.
  - `agenda-acoes.test.ts` (mock de `@/lib/organizacao`, `@/lib/supabase/servidor` com builder encadeável como em `pacientes-acoes.test.ts`, `next/navigation` com `redirect` que lança): `criarAtendimento` simples grava 1 linha com `org_id` da organização, `profissional_id` do usuário, `inicio` em UTC correto para "2026-11-30 23:30" (`2026-12-01T02:30:00.000Z`) e redireciona para `/agenda?d=2026-11-30`; recorrência terças e quintas por duas semanas grava 5 linhas com o mesmo `recorrencia_id`; série de 61 ocorrências não grava e devolve a mensagem do limite; com conflito e sem `ignorar_conflito` não grava e devolve `conflitos`; com `ignorar_conflito=on` grava; local `domicilio` copia o endereço do paciente; `domicilio` sem endereço devolve o erro em `endereco`; `mudarStatus` de `realizado` para `agendado` devolve `ok: false`; `mudarStatus` para `confirmado` faz `update` filtrando por `id` e `org_id`; `remarcarAtendimento` volta o status para `agendado` e zera `remarcacao_pedida_em`; `atendimentosDoPeriodo("2026-11-30","2026-11-30")` consulta de `2026-11-30T03:00:00.000Z` a `2026-12-01T03:00:00.000Z`.
- [ ] **Step 2: Rodar e ver falhar.**
- [ ] **Step 3: Implementar** os dois arquivos. O paciente de outra organização é recusado pelo banco (Task 1); a action também confere lendo o paciente pelo client do usuário e devolve `erros.paciente_id = "Paciente não encontrado."` se vier vazio.
- [ ] **Step 4: Rodar e ver passar** — o conjunto da task e depois a suíte inteira.
- [ ] **Step 5: Commit** — `feat: criar, remarcar e mudar status de atendimentos`.

---

### Task 6: Telas da agenda — dia, semana, mês, novo atendimento e detalhe

**Files:**
- Modify: `src/app/(app)/agenda/page.tsx` (substitui o placeholder)
- Create: `src/app/(app)/agenda/CartaoAtendimento.tsx`, `TiraDias.tsx`, `VisaoDia.tsx`, `VisaoSemana.tsx`, `VisaoMes.tsx`
- Create: `src/app/(app)/agenda/novo/page.tsx`, `FormAtendimento.tsx`
- Create: `src/app/(app)/agenda/[id]/page.tsx`, `AcoesAtendimento.tsx`, `BotoesWhatsApp.tsx`
- Modify: `src/app/(app)/novo/page.tsx` ("Novo atendimento" passa a ser link para `/agenda/novo`)
- Modify: `src/app/globals.css` (cores de status e grades; tokens dos mockups)
- Test: `tests/unit/cartao-atendimento.test.tsx`, `tests/unit/form-atendimento.test.tsx`, `tests/unit/botoes-whatsapp.test.tsx`

**Interfaces:**
- Consumes: Tasks 2 a 5; `rotulos`; `NavApp`; `Icone`.
- Produces:
  - `CartaoAtendimento({ a, segmento }: { a: AtendimentoComPaciente; segmento: Segmento })`: link para `/agenda/{id}`; mostra hora, nome do paciente e o status (classe `status-<valor>`); `cancelado` com texto riscado; `realizado` com o ícone `check`.
  - `/agenda?d=YYYY-MM-DD&v=dia|semana|mes` (padrão: hoje e `dia`): título com o mês, `TiraDias` (7 dias da semana, pontinhos com a contagem do dia, link por dia), abas Dia/Semana/Mês (links), a visão escolhida e, no segmento domiciliar, o botão "Roteiro" (rota da Task 7). Dados vêm de `atendimentosDoPeriodo`.
  - `VisaoDia`: lista por hora (cartões em ordem). `VisaoSemana`: grade de 7 colunas com os cartões compactos. `VisaoMes`: grade do mês com a contagem por dia, cada dia leva a `?d=...&v=dia`.
  - `FormAtendimento({ segmento, pacientes, inicial?, acao })` (client): campos da Task 5 (paciente por `<select>` com os pacientes ativos; `tipo`, `local`, `data`, `hora`, `duracao_min`, `valor`, `endereco` visível só em domicílio; "Repetir toda semana" revela os dias e "Até quando"); mostra o aviso de conflito vindo da action ("Já existe atendimento nesse horário: Jorge Alves às 10:00. Você pode agendar mesmo assim.") com o botão "Agendar mesmo assim" que reenvia com `ignorar_conflito=on`; botão principal "Agendar {unidade}" (`Agendar visita`, `Agendar sessão`, `Agendar aula`); erros por campo com `CampoTexto`.
  - `/agenda/novo?paciente=<id>&d=<data>`: pré-seleciona paciente e data; valores padrão por segmento (domiciliar: tipo `sessao`, local `domicilio`; clínica: `sessao`, `consultorio`; Pilates: `aula`, `consultorio`).
  - `/agenda/[id]`: dados do atendimento e do paciente (nome, data e hora, local, endereço com "Ir" Maps e Waze: `https://waze.com/ul?q=<endereço codificado>`), selo de status, aviso "Pediu para remarcar" quando há `remarcacao_pedida_em`, botões de status permitidos por `podeMudarStatus` com os rótulos "Confirmar", "Realizado", "Faltou", "Cancelar" e "Reagendar" (este abre `remarcarAtendimento`), `BotoesWhatsApp` e o histórico das mensagens ("Lembrete enviado às 18h12").
  - `BotoesWhatsApp({ paciente, atendimento, modelos, vars, linkConfirmacao })` (client): para cada tipo aplicável (`confirmacao`, `lembrete`, `remarcacao`, `a_caminho`) um link `<a target="_blank" rel="noopener noreferrer">` para `urlWhatsAppComTexto(telefone, renderizarModelo(...))`; ao tocar, chama `registrarMensagem` sem esperar. Paciente sem telefone: os botões ficam desabilitados e aparece "Cadastre o telefone do paciente para enviar mensagens." com link para a edição. O `{link}` de confirmação é gerado por um botão "Gerar link de confirmação" (chama `criarLinkConfirmacao` e injeta a URL absoluta `${origin}/c/<token>` no texto antes de montar o link).

- [ ] **Step 1: Escrever os testes:**
  - `cartao-atendimento.test.tsx`: mostra "09:30" e o nome; a classe `status-confirmado` para confirmado; `cancelado` com `text-decoration: line-through` (ou classe `status-cancelado`); `realizado` tem o ícone de check (`svg`) e a classe `status-realizado`; o link vai para `/agenda/{id}`.
  - `form-atendimento.test.tsx`: domiciliar mostra o campo "Endereço da visita" só com local domicílio; o botão diz "Agendar visita" (domiciliar), "Agendar sessão" (clínica), "Agendar aula" (pilates); marcar "Repetir toda semana" revela "Segunda" a "Domingo" e "Repetir até"; quando a action devolve `conflitos`, aparece o aviso com o nome e a hora e o botão "Agendar mesmo assim", e tocar nele reenvia com `ignorar_conflito=on`; erro de campo aparece com `role=alert` e `aria-invalid`.
  - `botoes-whatsapp.test.tsx`: com telefone, o link de confirmação tem `href` `https://wa.me/55...?text=` com o texto renderizado e `target="_blank"`; tocar chama `registrarMensagem` (mock) com o tipo certo; sem telefone, os botões estão desabilitados e a explicação aparece; um modelo editado pela organização substitui o padrão.
- [ ] **Step 2: Rodar e ver falhar.**
- [ ] **Step 3: Implementar** as telas e componentes. As páginas lêem `searchParams` e `params` dentro de `<Suspense>` (padrão da Fase 1). Estilos: reaproveite `.cartao`, `.botao-forte`, `.botao-secundario`, `.em-breve`, `.avatar-iniciais`; acrescente as classes de status e das grades em `globals.css`.
- [ ] **Step 4: Rodar e ver passar** e depois `npx tsc --noEmit`, `npm run lint`, `npm run build`. Expected: sem erros.
- [ ] **Step 5: Commit** — `feat: agenda em dia, semana e mês, novo atendimento e detalhe`.

---

### Task 7: Tela Hoje com o trajeto do dia e o roteiro

**Files:**
- Modify: `src/app/(app)/TelaHoje.tsx`, `src/app/(app)/page.tsx`
- Create: `src/app/(app)/agenda/roteiro/page.tsx`, `src/components/TrajetoDoDia.tsx`
- Modify: `src/app/globals.css` (trajeto)
- Test: `tests/unit/hoje.test.tsx` (ampliar), `tests/unit/trajeto.test.tsx`

**Interfaces:**
- Produces:
  - `TrajetoDoDia({ paradas, agoraISO }: { paradas: { id: string; hora: string; nome: string; status: StatusAtendimento }[]; agoraISO: string })` — linha vertical com uma parada por atendimento (a de `realizado` preenchida, a próxima destacada, as futuras vazadas, `cancelado` riscada); a "próxima" é a primeira parada não finalizada cujo `inicio` ainda não passou ou a que está em andamento.
  - `TelaHoje` ganha as props `atendimentos: AtendimentoComPaciente[]`, `segmento`, `lembretesAmanha: { id: string; nome: string }[]` e mantém `dataTexto`, `nomeOrg`, `pessoa`, `totalPessoas`:
    - cartão "próximo atendimento" (hora grande, nome, endereço; botões "Ir" (Maps), "Avisar" (modelo `a_caminho` pelo WhatsApp, só se houver telefone) e "Iniciar {unidade}" (leva ao detalhe)) quando há um próximo;
    - o `TrajetoDoDia` com todos os atendimentos do dia;
    - pendência "N lembretes de amanhã para enviar" (atendimentos de amanhã com status `agendado`/`confirmado` e sem `mensagens_enviadas` do tipo `lembrete`), com botão "Enviar" que leva a `/agenda?d=<amanhã>`;
    - pendência "N pediram para remarcar" (hoje em diante, com `remarcacao_pedida_em`);
    - estado vazio "Nenhum atendimento hoje." (mantém o botão de cadastrar quando não há pessoas).
  - `/agenda/roteiro?d=YYYY-MM-DD` (só faz sentido no domiciliar, mas abre em qualquer segmento): lista ordenada com hora, nome, endereço completo, e os botões "Maps" e "Waze" por parada.

- [ ] **Step 1: Escrever os testes:**
  - `trajeto.test.tsx`: renderiza uma parada por atendimento na ordem; a parada `realizado` tem `data-estado="feita"`, a primeira futura `data-estado="proxima"` e as demais `data-estado="futura"`; `cancelado` não vira próxima.
  - `hoje.test.tsx` (acrescentar, sem quebrar os existentes): com atendimentos, aparece o cartão do próximo com "Ir" apontando para `https://www.google.com/maps/dir/?api=1&destination=...`, "Avisar" com `wa.me` e `text` do modelo `a_caminho`, e o botão "Iniciar visita" para `/agenda/{id}`; "3 lembretes de amanhã para enviar" aparece com o plural certo e "1 lembrete de amanhã para enviar" no singular; sem atendimentos, "Nenhum atendimento hoje."; paciente sem telefone esconde "Avisar".
- [ ] **Step 2: Rodar e ver falhar.**
- [ ] **Step 3: Implementar.** A página `/` busca (dentro de `Suspense`) os atendimentos de hoje, os de amanhã, as mensagens de lembrete já enviadas e os pedidos de remarcação, e passa a `TelaHoje`.
- [ ] **Step 4: Rodar e ver passar**, depois suíte inteira, `tsc`, lint e build.
- [ ] **Step 5: Commit** — `feat: tela Hoje com trajeto do dia, pendências e roteiro`.

---

### Task 8: Modelos de mensagem editáveis

**Files:**
- Create: `src/lib/modelos-mensagem.ts` (server-only: leitura mesclada)
- Create: `src/app/(app)/mais/mensagens/page.tsx`, `FormModelo.tsx`, `acoes.ts`
- Modify: `src/app/(app)/mais/page.tsx` (link "Mensagens do WhatsApp")
- Test: `tests/unit/modelos-acoes.test.ts`, `tests/unit/form-modelo.test.tsx`

**Interfaces:**
- Produces:
  - `modelosDaOrganizacao(): Promise<Record<TipoMensagem, string>>` — `MODELOS_PADRAO` sobrescrito pelas linhas de `modelos_mensagem` da organização.
  - `salvarModelo(tipo: TipoMensagem, texto: string): Promise<ResultadoAcao>` — upsert em `(org_id, tipo)`; texto aparado de 1 a 1000 caracteres ("O texto não pode ficar vazio." / "Máximo de 1000 caracteres."); recusa `tipo` fora da lista.
  - `restaurarModelo(tipo: TipoMensagem): Promise<void>` — apaga a linha da organização.
  - `FormModelo({ tipo, texto, padrao, salvar, restaurar })` (client): `textarea` com rótulo do tipo, a lista de variáveis disponíveis como botões que inserem `{variavel}` no cursor, uma prévia com dados de exemplo ("Olá, Lourdes! ..."), "Salvar" e "Restaurar o padrão".
  - Página `/mais/mensagens`: um `FormModelo` por tipo de `TIPOS_MENSAGEM`.

- [ ] **Step 1: Escrever os testes:** `salvarModelo` com texto válido faz upsert com `org_id` da organização atual e `tipo`; texto em branco e texto de 1001 caracteres devolvem as mensagens exatas e não gravam; tipo inválido não grava; `restaurarModelo` apaga filtrando por `org_id` e `tipo`; `modelosDaOrganizacao` devolve o padrão para tipos sem linha e o texto da organização para os que têm; `FormModelo` mostra a prévia renderizada, insere a variável escolhida no texto e chama `restaurar` ao tocar em "Restaurar o padrão".
- [ ] **Step 2: Rodar e ver falhar.**
- [ ] **Step 3: Implementar.** `BotoesWhatsApp` (Task 6) passa a receber os modelos de `modelosDaOrganizacao()` na página de detalhe.
- [ ] **Step 4: Rodar e ver passar**, suíte inteira, `tsc`, lint.
- [ ] **Step 5: Commit** — `feat: modelos de mensagem do WhatsApp editáveis`.

---

### Task 9: Ficha do paciente, atalhos e E2E da agenda

**Files:**
- Modify: `src/app/(app)/pacientes/[id]/page.tsx` (aba Agenda real e botão "Agendar")
- Create: `e2e/agenda.spec.ts`
- Modify: `e2e/fundacao.spec.ts` apenas se algum seletor mudou (os links "Mostrar arquivados" e afins não mudam)

**Interfaces:**
- Consumes: `atendimentosDoPaciente`, `CartaoAtendimento` ou uma lista simples com data, hora e status.
- Produces: na ficha, botão "Agendar {unidade}" → `/agenda/novo?paciente=<id>`; aba Agenda lista os últimos atendimentos (data, hora, status, link ao detalhe) ou "Nenhum atendimento ainda."

- [ ] **Step 1: Escrever `e2e/agenda.spec.ts`** (cabeçalho, `beforeAll`, `afterAll` e limpeza como em `fundacao.spec.ts`; a limpeza apaga, nesta ordem, `links_publicos`, `mensagens_enviadas`, `modelos_mensagem`, `atendimentos`, depois `pacientes` e `auditoria` das organizações criadas, o usuário e as organizações; `test.setTimeout(120_000)`). Fluxo:
  1. Cadastra por convite, cria um consultório domiciliar e um paciente com endereço e telefone `(11) 98765-4321`.
  2. Na ficha, "Agendar visita"; preenche data de amanhã às 09:30, repete às terças e quintas por duas semanas; confirma; cai em `/agenda` e a visão mostra "Lourdes Pereira" no primeiro dia.
  3. Cria um segundo atendimento no mesmo horário: aparece o aviso de conflito; "Agendar mesmo assim" grava.
  4. Abre o primeiro atendimento; "Gerar link de confirmação"; o botão de confirmação tem `href` começando em `https://wa.me/5511987654321?text=`; lê o texto decodificado e extrai o caminho `/c/<token>`.
  5. Em outra aba **sem login** (`browser.newContext()`), abre `/c/<token>`: vê "Confirma sua" com o primeiro nome e **não** vê o endereço nem o sobrenome; toca em "Confirmar" e vê "Presença confirmada."
  6. Volta ao detalhe: o selo diz "Confirmado".
  7. Marca "Faltou"; o selo vira "Faltou"; tenta abrir `/c/<token>` de novo em contexto anônimo: "Link inválido ou expirado." (atendimento já não aceita confirmação).
  8. `/c/token-que-nao-existe` mostra "Link inválido ou expirado." com status 200 e sem dados.
  9. Em "Mais > Mensagens do WhatsApp", edita o modelo de lembrete, salva e confirma que o detalhe usa o texto novo.
  10. A tela Hoje, quando o atendimento é de hoje, mostra o trajeto (para isso, no passo 2 crie também um atendimento para hoje às 23:00).
- [ ] **Step 2: Rodar** — suba o servidor (`npm run build`, depois `npx next start -p 3100` em segundo plano) e rode `$env:E2E_SUPABASE="1"; $env:E2E_PORTA="3100"; npx playwright test`. Expected: `acesso`, `fundacao` e `agenda` passam. Em redirecionamentos de server action, espere `waitForLoadState("networkidle")` antes do próximo clique (ruling da Fase 1).
- [ ] **Step 3: Lint, tipos e commit** — `npm run lint`, `npx tsc --noEmit`; commit `feat: ficha do paciente com agenda e e2e da agenda`.

---

## Próximas fases (planos próprios)

| Plano | Conteúdo |
|---|---|
| Fase 2b | Turmas do Pilates: horário fixo, capacidade, alunos, aulas geradas por mês e reposição |
| Fase 3 | Prontuário, ditado, STT, Claude, cota (§4.5) |
| Fase 4 | Financeiro, pacotes, lançamento ao marcar "realizado" (§4.6) |
| Fase 5 | Avaliações e `/q/[token]` (§4.7) |
| Fase 6 | Exercícios e `/p/[token]` (§4.8) |
| Fase 7 | Relatório PDF e reescrita de privacidade e termos (§4.9, §7) |
