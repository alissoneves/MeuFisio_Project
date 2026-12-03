# MeuFisio 2.0 — Fase 3: Prontuário eletrônico com ditado e IA — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans (inline) or superpowers:subagent-driven-development. Steps use checkbox (`- [ ]`) syntax.

**Goal:** O profissional registra a evolução da sessão (SOAP + dor + condutas) por ditado de voz gratuito, por texto livre ou à mão, pede à IA para organizar o texto em SOAP, revisa e assina. A evolução assinada não muda mais; correções viram adendo. Sessão realizada sem evolução assinada vira pendência em Hoje.

**Architecture:** Tabelas `evolucoes`, `adendos` e `uso_ia` com RLS por `is_membro`; a imutabilidade da evolução assinada é garantida por trigger. O ditado usa a **Web Speech API do navegador (grátis, sem servidor)** atrás de uma interface em `src/lib/ia/transcricao.ts`. Uma rota `POST /api/ia/evolucao` chama o Claude (`claude-sonnet-5-5`) para organizar a transcrição e devolve JSON validado com zod; a IA é **opcional**: sem chave ou sem cota, o formulário manual funciona igual.

**Tech Stack:** Next.js 16 (cacheComponents), React 19, Supabase (Postgres + RLS + pgTAP), zod 4, `@anthropic-ai/sdk`, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-11-30-meufisio-gestao-design.md` §4.5 e §7. Mockup: `docs/superpowers/specs/mockups/gestao-prontuario.html`.

## Decisões desta fase (registrar no ledger na Task 1)

- **Transcrição gratuita:** o usuário não quer pagar provedor de STT. O ditado usa `SpeechRecognition`/`webkitSpeechRecognition` (pt-BR) do navegador: sem custo, sem upload nosso. Limites aceitos: funciona em Chrome, Edge e Safari recentes e não no Firefox; no Chrome/Android o navegador envia o áudio ao serviço de voz do próprio navegador (Google). Por isso o botão do microfone mostra um aviso curto sobre isso e o ditado é sempre opcional. Onde não houver suporte, o botão some e sobra o texto livre (o teclado do celular também tem ditado). A interface `Transcritor` permite trocar depois por Whisper no aparelho sem mexer nas telas.
- **O spec previa `MediaRecorder` + `/api/ia/transcrever`:** fica de fora; o áudio nunca chega ao nosso servidor, então a regra "áudio não é armazenado" vale por construção.
- **Claude é o único custo possível** e é opcional: precisa de `ANTHROPIC_API_KEY` no servidor. A cota mensal por organização limita o gasto (`config_app.ia_limite_mensal`, padrão 100 evoluções).

## Fora desta fase

- **Anexos** (fotos, exames, bucket `prontuario`), **"Resumir histórico"** e **"Sugerir objetivos e plano"**: viram a Fase 3b.
- **Exportar dados do paciente** e a reescrita de privacidade e termos: Fase 7.
- **Evolução sem atendimento** (nota avulsa): toda evolução pertence a um atendimento.

## Global Constraints

- Mesmas das Fases 1 a 2b: ler o guia do Next em `node_modules/next/dist/docs/` antes de rota, action ou route handler; dados do usuário só em `<Suspense>` + `connection()`; nunca imprimir `SUPABASE_DB_URL` nem chaves; ações do servidor passadas como props a componentes cliente; `UPDATE` por coluna (revoke/grant) para campos imutáveis.
- **Ler a skill `claude-api` antes de escrever a chamada ao Claude** (modelo `claude-sonnet-5-5`, parâmetros, SDK).
- **Privacidade no envio à IA:** o prompt nunca leva nome, CPF, telefone nem endereço; o paciente é "o paciente". Só vão a transcrição, a queixa/diagnóstico e o texto da última evolução.
- **Nada é salvo sem revisão:** a rota de IA só devolve sugestão; quem grava é o profissional ao salvar ou assinar. Campos preenchidos pela IA ficam marcados até serem editados ou aceitos.
- Evolução: `subjetivo`, `objetivo`, `avaliacao`, `plano` (texto até 4000 caracteres cada), `dor` 0–10 opcional, `condutas` até 20 tags de até 40 caracteres, `origem` `manual | ia`. Adendo: texto de 1 a 2000 caracteres.
- Assinar exige ao menos um dos quatro campos SOAP preenchido.
- O aviso fixo da IA é exatamente: *"Sugestão gerada por IA. A decisão clínica é sua."*

## Review Focus

- **Evolução assinada editada por qualquer via:** update direto pela API, delete, troca de `atendimento_id` ou `paciente_id`, reassinar com outra data. O trigger e o `grant` por coluna recusam (Task 1, pgTAP).
- **Duas evoluções para o mesmo atendimento:** o banco garante uma só; salvar de novo atualiza o rascunho (Task 1 e 4).
- **Adendo em evolução não assinada ou de outra organização:** recusado (Task 1).
- **Saída da IA inválida** (JSON quebrado, campos faltando, dor 11, texto gigante, cercas de markdown): descartada com mensagem e o texto ditado preservado (Task 2 e 3).
- **Cota estourada e chave ausente:** respostas claras (429 e 503), sem gastar chamada, e o formulário manual segue utilizável (Task 3 e 4).
- **Dados pessoais no prompt:** o nome do paciente nunca aparece no texto enviado, nem se o profissional o digitar? (o texto ditado é do profissional; o app não adiciona nada identificável) (Task 2).
- **Navegador sem suporte a voz ou permissão negada do microfone:** o botão some ou explica, e nada trava (Task 4).
- **Sair da tela com texto não salvo:** o rascunho vai no formulário; o ditado em andamento é parado ao desmontar (Task 4).

---

### Task 1: Banco — evoluções, adendos e uso de IA

**Files:**
- Create: `supabase/migrations/0013_prontuario.sql`, `supabase/tests/prontuario.test.sql`

**Interfaces:**
- Produces: `evolucoes(id, org_id, paciente_id, atendimento_id unique, subjetivo, objetivo, avaliacao, plano, dor smallint null 0–10, condutas text[], origem 'manual'|'ia', assinada_em, assinada_por, criado_em, atualizado_em)`; `adendos(id, org_id, evolucao_id, texto, autor_id, criado_em)`; `uso_ia(id, org_id, tipo 'evolucao', tokens_entrada int, tokens_saida int, criado_em)`; `config_app` ganha a chave `ia_limite_mensal` = 100.

- [ ] **Step 1: Escrever `supabase/tests/prontuario.test.sql` (falha primeiro).** Casos: membro cria rascunho para atendimento da própria organização; paciente e atendimento de outra organização recusados (`42501`); segunda evolução do mesmo atendimento recusada (`23505`); `dor` 11 recusada (`23514`); condutas com mais de 20 itens recusada (`23514`); assinar sem nenhum campo SOAP recusado (`23514`); assinar grava `assinada_em` e `assinada_por` pelo servidor (ignora o valor enviado); depois de assinada: `update` de qualquer campo recusado (`P0001`), `delete` recusado (`42501`), `atendimento_id` e `paciente_id` não alteráveis (`42501`); adendo em evolução não assinada recusado (`42501`), em assinada aceito, e adendo não é editável nem apagável (`42501`); usuário 2 não enxerga evoluções, adendos nem `uso_ia` do usuário 1; anônimo sem acesso (`42501`); `uso_ia` aceita só o próprio `org_id` do membro.
- [ ] **Step 2: Rodar `npm run test:db`.** Expected: falha por tabela inexistente.
- [ ] **Step 3: Escrever a migração 0013.** RLS com `public.is_membro(org_id)`; `with check` de insert em `evolucoes` exige paciente e atendimento da mesma organização e o atendimento do mesmo paciente; `auditar()` em `evolucoes` e `adendos`; `tocar_atualizado_em` em `evolucoes`; `revoke all ... from anon`; `revoke delete` em tudo; update por coluna em `evolucoes` (`subjetivo, objetivo, avaliacao, plano, dor, condutas, origem, assinada_em`); trigger `before update` que, se `old.assinada_em` não é nulo, levanta `P0001` ("Evolução assinada não pode ser alterada") e, na transição de nulo para assinado, define `assinada_em = now()` e `assinada_por = auth.uid()`; CHECK de que assinada exige algum campo SOAP não vazio; policy de insert em `adendos` exige evolução assinada da mesma organização; `adendos` sem update nem delete; `insert into config_app (chave, valor) values ('ia_limite_mensal', '100'::jsonb) on conflict do nothing`.
- [ ] **Step 4: `npm run db:push` e `npm run test:db`.** Expected: tudo verde.
- [ ] **Step 5: Commit.**

### Task 2: Regras do prontuário e da IA (puro)

**Files:**
- Create: `src/lib/prontuario.ts`, `src/lib/ia/transcricao.ts`, `src/lib/ia/evolucao.ts`, `tests/unit/{prontuario,transcricao,ia-evolucao}.test.ts`

**Interfaces:**
- Produces em `prontuario.ts`: `esquemaEvolucao()` (zod; entrada de FormData: textos, `dor` vazio vira null, `condutas` string separada por vírgula ou várias; mensagens em português); `normalizarCondutas(entrada: string | string[]): string[]` (trim, minúsculas não; remove vazias e duplicadas sem diferenciar maiúsculas, limita 20 e 40 caracteres); `esquemaAdendo()`; `evolucaoAssinada(e: { assinada_em: string | null }): boolean`; `atendimentosSemEvolucao(atendimentos: { id: string; status: string }[], evolucoesAssinadas: Set<string>): string[]` (ids de realizados sem evolução assinada).
- Produces em `ia/transcricao.ts`: `type Transcritor = { suportado: boolean; iniciar(aoTexto: (texto: string, final: boolean) => void, aoErro: (motivo: "permissao" | "sem-fala" | "indisponivel") => void): void; parar(): void }`; `criarTranscritor(janela: Window): Transcritor` (usa `SpeechRecognition` ou `webkitSpeechRecognition`, `lang: "pt-BR"`, `continuous`, `interimResults`; `suportado: false` quando nenhum existe); `juntarTrechos(base: string, trecho: string): string` (acrescenta com um espaço, sem duplicar espaços nem começar com espaço).
- Produces em `ia/evolucao.ts`: `montarPrompt(e: { transcricao: string; queixa?: string | null; ultimaEvolucao?: string | null }): { sistema: string; usuario: string }`; `esquemaSaidaIA` (zod: `subjetivo`, `objetivo`, `avaliacao`, `plano` strings até 4000, `dor` inteiro 0–10 ou null, `condutas` até 20 strings); `lerSaidaIA(texto: string): { ok: true; dados: SaidaIA } | { ok: false }` (aceita JSON puro ou dentro de cerca de markdown ```json); `limiteAtingido(usados: number, limite: number): boolean`; `MAX_TRANSCRICAO = 12000`.

- [ ] **Step 1: Escrever os testes (falham).** `normalizarCondutas`: duplicadas ignorando maiúsculas, vazias, mais de 20, mais de 40 caracteres; `esquemaEvolucao`: dor "" vira null, "11" recusado, "7" vira 7, texto de 4001 recusado; `atendimentosSemEvolucao` só traz realizados sem assinada; `juntarTrechos("", "oi")` é "oi", `("a ", " b")` é "a b"; `criarTranscritor` com janela sem API devolve `suportado: false` e com `webkitSpeechRecognition` falso: `lang` é "pt-BR", `iniciar` dispara os textos parciais e finais, erro `not-allowed` vira "permissao" e `no-speech` vira "sem-fala", `parar` chama `stop`; `montarPrompt`: contém a transcrição e a queixa, **não contém** um nome passado por engano em campo que o prompt não aceita (o tipo não tem nome; testar que a string do sistema manda não inventar dados e tratar o paciente como "o paciente"), e corta a transcrição acima de `MAX_TRANSCRICAO`; `lerSaidaIA`: JSON puro, JSON em cerca ```json, dor 11, campo faltando, texto que não é JSON e texto gigante resultam em `ok: false` quando inválidos; `limiteAtingido(100, 100)` é verdadeiro e `(99, 100)` falso.
- [ ] **Step 2: Rodar e ver falhar.**
- [ ] **Step 3: Implementar os três módulos** com as assinaturas acima. O prompt de sistema pede só JSON, em português, sem inventar achados que não estejam no texto, deixando campo vazio quando faltar informação.
- [ ] **Step 4: Rodar os testes.** Expected: verde.
- [ ] **Step 5: Commit.**

### Task 3: Rota da IA com cota

**Files:**
- Create: `src/app/api/ia/evolucao/route.ts`, `src/lib/ia/cliente.ts`, `tests/unit/api-ia-evolucao.test.ts`
- Modify: `package.json` (`@anthropic-ai/sdk`), `.env.example` se existir (documentar `ANTHROPIC_API_KEY`, sem valor)

**Interfaces:**
- Consumes: `montarPrompt`, `lerSaidaIA`, `limiteAtingido`, `MAX_TRANSCRICAO` (Task 2); `exigirOrganizacao`; `criarClienteServidor`.
- Produces: `POST /api/ia/evolucao` com corpo `{ transcricao: string; atendimentoId: string }`. Respostas: `200 { sugestao: SaidaIA }`; `400` corpo inválido ou transcrição vazia ou acima de `MAX_TRANSCRICAO`; `401` sem login; `404` atendimento que não é da organização; `429 { erro: "Limite mensal de IA atingido." }`; `502` saída da IA inválida (`{ erro: "A IA não devolveu um texto utilizável. Seu ditado foi mantido." }`); `503` sem `ANTHROPIC_API_KEY` (`{ erro: "A IA não está configurada. Preencha à mão." }`). Cada chamada com sucesso grava uma linha em `uso_ia` (tokens). `cliente.ts` exporta `chamarClaude(p: { sistema: string; usuario: string }): Promise<{ texto: string; tokensEntrada: number; tokensSaida: number }>` — único ponto que importa o SDK, para o teste trocar por um falso.

- [ ] **Step 1: Ler a skill `claude-api`.** Usar o modelo `claude-sonnet-5-5` e `max_tokens` adequado ao JSON.
- [ ] **Step 2: Escrever os testes com `chamarClaude` falso (falham).** Cada status acima; o corpo enviado ao Claude vem de `montarPrompt` (sem nome do paciente, mesmo o atendimento tendo um paciente com nome no banco falso); a queixa e a última evolução vêm do banco da organização, nunca do corpo; a cota é lida do mês corrente em São Paulo e não chama o Claude quando estourada; sucesso grava `uso_ia`; falha do Claude (exceção) devolve 502 sem gravar `uso_ia`.
- [ ] **Step 3: Rodar e ver falhar.**
- [ ] **Step 4: Implementar rota e cliente.** Cota: `count` de `uso_ia` da organização desde o primeiro dia do mês em SP; limite de `config_app.ia_limite_mensal` (padrão 100 se ausente).
- [ ] **Step 5: Rodar a suíte, `tsc` e lint.** Expected: verde.
- [ ] **Step 6: Commit.**

### Task 4: Actions e tela da evolução

**Files:**
- Create: `src/app/(app)/agenda/[id]/evolucao/{page.tsx,FormEvolucao.tsx,Ditado.tsx}`, `src/app/(app)/prontuario/acoes.ts`, `tests/unit/{prontuario-acoes,form-evolucao,ditado}.test.ts(x)`
- Modify: `src/app/(app)/agenda/[id]/page.tsx` (botão "Registrar evolução" ou "Ver evolução" para atendimentos que não sejam cancelado)

**Interfaces:**
- Consumes: `esquemaEvolucao`, `esquemaAdendo`, `normalizarCondutas` (Task 2); `criarTranscritor`, `juntarTrechos`; a rota da Task 3.
- Produces em `prontuario/acoes.ts`: `salvarEvolucao(atendimentoId: string, form: FormData): Promise<ResultadoAcao>` (upsert por `atendimento_id` enquanto não assinada; recusa se já assinada: "Evolução assinada não pode ser alterada."); `assinarEvolucao(atendimentoId: string, form: FormData): Promise<ResultadoAcao>` (salva e assina na mesma chamada; exige algum campo SOAP); `adicionarAdendo(evolucaoId: string, form: FormData): Promise<ResultadoAcao>`; `obterEvolucao(atendimentoId: string): Promise<EvolucaoCompleta | null>` (com adendos); `evolucoesDoPaciente(pacienteId: string): Promise<EvolucaoResumo[]>`; `atendimentosPendentesDeEvolucao(): Promise<AtendimentoComPaciente[]>` (realizados nos últimos 30 dias sem evolução assinada).
- Produces: `Ditado` (props `aoTexto(textoAcumulado: string)`, `criarTranscritor` injetável; botão "Ditar" liga e desliga, aviso sobre o serviço de voz do navegador, mensagem para permissão negada e para ausência de fala, some quando `suportado` é falso, para ao desmontar); `FormEvolucao` (campos Subjetivo, Objetivo, Avaliação, Plano, Dor, Condutas; área "Texto livre ou ditado" com "Organizar com IA" que chama a rota e preenche os campos marcando-os "Sugerido pela IA" até serem editados ou aceitos; botões "Salvar rascunho" e "Assinar"; evolução assinada vira somente leitura com a lista de adendos e o formulário de adendo; o aviso fixo da IA; erro 429/503/502 como alerta sem perder o texto).

- [ ] **Step 1: Escrever os testes (falham).** Ações: assinada recusa edição; salvar faz upsert por atendimento com `org_id` e `paciente_id` lidos do atendimento (nunca do formulário); assinar sem SOAP devolve erro por campo; `origem` fica `ia` quando algum campo veio da IA (campo oculto `origem`); adendo só em evolução assinada; `atendimentosPendentesDeEvolucao` filtra status realizado e janela de 30 dias. `Ditado`: texto parcial e final chegam acumulados, permissão negada e "sem fala" mostram mensagem, `suportado: false` não renderiza o botão, desmontar chama `parar`. `FormEvolucao`: "Organizar com IA" envia só a transcrição e o `atendimentoId`, preenche os campos, marca "Sugerido pela IA" e remove a marca ao editar o campo; 429, 503 e 502 mostram a mensagem da rota e mantêm o texto; assinada é somente leitura e mostra adendos; o aviso fixo aparece quando há sugestão.
- [ ] **Step 2: Rodar e ver falhar.**
- [ ] **Step 3: Implementar ações, componentes e página** (página com `connection()` + `<Suspense>`; recusar atendimento de outra organização com `notFound()`).
- [ ] **Step 4: Rodar a suíte, `tsc` e lint.** Expected: verde.
- [ ] **Step 5: Commit.**

### Task 5: Prontuário na ficha, pendência em Hoje e E2E

**Files:**
- Create: `e2e/prontuario.spec.ts`, `tests/unit/aba-prontuario.test.tsx`
- Modify: `src/app/(app)/pacientes/[id]/page.tsx` (aba Prontuário com as evoluções e adendos, mais recentes primeiro), `src/app/(app)/page.tsx` e `src/app/(app)/TelaHoje.tsx` (pendência "N evoluções para assinar" com link para a primeira), `tests/unit/hoje.test.tsx`

**Interfaces:**
- Consumes: `evolucoesDoPaciente`, `atendimentosPendentesDeEvolucao` (Task 4).
- Produces: componente `AbaProntuario` (lista de evoluções com data, dor, condutas, selo "Assinada" ou "Rascunho", link para a evolução); prop opcional `pendenciasEvolucao: { id: string; paciente: string }[]` em `TelaHoje`.

- [ ] **Step 1: Escrever os testes (falham).** `AbaProntuario`: vazio orienta, lista com selo e link; `TelaHoje`: sem pendência não mostra o aviso, com 1 mostra "1 evolução para assinar" no singular e com 3 "3 evoluções para assinar", com link para a evolução mais antiga.
- [ ] **Step 2: Rodar e ver falhar.**
- [ ] **Step 3: Implementar.**
- [ ] **Step 4: Escrever `e2e/prontuario.spec.ts`.** Cadastro por convite (domiciliar), paciente, atendimento de hoje, marcar como realizado, ver a pendência em Hoje, abrir "Registrar evolução", digitar o texto livre, interceptar `POST /api/ia/evolucao` com `page.route` devolvendo um SOAP fixo, "Organizar com IA", conferir campos preenchidos com a marca de IA, editar um campo, assinar, ver a evolução somente leitura, adicionar adendo, conferir na aba Prontuário da ficha e que a pendência sumiu de Hoje. Limpeza na ordem das dependências (`adendos`, `evolucoes`, depois o resto como em `agenda.spec.ts`; `uso_ia` por organização).
- [ ] **Step 5: `npm run build`, subir `next start -p 3100` e rodar `E2E_SUPABASE=1 E2E_PORTA=3100 npx playwright test`.** Expected: todos verdes.
- [ ] **Step 6: Commit.**
