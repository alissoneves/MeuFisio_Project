# MeuFisio — Assistente do Estudante (v1) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Construir o meufisio.com.br v1: um PWA em que estudantes de fisioterapia **investigam** queixas ortopédicas (mapa do corpo → perguntas → hipóteses → testes → conduta) e **avaliam** pacientes com diagnóstico em 6 áreas (escalas calculadas, segurança, objetivos, conduta), tudo a partir de uma **base de conhecimento revisada**, sem IA ao vivo e sem custo por uso.

**Architecture:** Next.js (App Router) na Vercel (`gru1`) + Supabase (São Paulo) para auth, casos, revisão e configuração. O conteúdo clínico fica em arquivos YAML no repositório, validados por Zod e compilados num **pacote JSON estático versionado** servido em `/conteudo/<versao>.json` e guardado pelo service worker; os motores de raciocínio são **funções TypeScript puras e determinísticas** que rodam no navegador (funcionam offline). O banco guarda só o que muda pelo app: casos, status de revisão, sugestões, vídeos, liberações por área, convites.

**Tech Stack:** Next.js 15+ / React / TypeScript estrito, Tailwind CSS, `@supabase/ssr` + `@supabase/supabase-js`, Supabase CLI local (Docker) + pgTAP, `zod`, `yaml`, `@serwist/next` (PWA), `idb-keyval` (fila offline), Vitest + Testing Library, Playwright.

**Spec:** `docs/superpowers/specs/2026-11-15-meufisio-assistente-estudante-design.md` (mockups em `docs/superpowers/specs/mockups/`). Leia o spec e os mockups antes de qualquer task.

## Global Constraints

- **Nenhuma IA ao vivo e nenhuma API paga por uso** em tempo de execução. Nenhuma dependência de SDK de IA no `package.json`.
- Interface e conteúdo em **português do Brasil**.
- **Nenhum campo de nome do paciente** (banco, formulários, conteúdo). Só `sexo` e `idade`.
- Aviso junto de todo texto livre do caso e das anotações: **"Não inclua dados que identifiquem o paciente."**
- Hipóteses: níveis `alta` / `media` / `baixa` (rótulos "Alta" / "Média" / "Baixa"); **nunca porcentagens**.
- Toda tela de resultado mostra: **"Hipóteses para você confirmar com testes e com seu preceptor — não é um diagnóstico."**
- Conduta só com artigo PubMed listado em `conteudo/artigos.yaml` (PMID verificado); item sem artigo não existe na base. v1 mostra **só PubMed**.
- Escalas com `licenca: protegida` **não** têm itens no conteúdo nem no app (só nome + referência). Na dúvida sobre a licença, `protegida`.
- Item de conteúdo não revisado mostra o selo **"conteúdo em revisão"**.
- Áreas/regiões não liberadas aparecem como **"em breve"** (exceto para `revisor`/`admin`, que veem tudo).
- Cadastro **só por convite** até `config_app.cadastro_publico = true`.
- Campo `perfis.plano` com padrão `'gratuito'`.
- **Somente ícones SVG próprios — nenhum emoji** na interface.
- Visual: logo MeuFisio fixo no topo de todas as telas (ação contextual à direita); tema claro/escuro seguindo o sistema + alternância manual; acentos `#3ee6a8` e `#1fb6d4`, verde-água `#0a8a5f`; ícones de menu em círculo com gradiente `linear-gradient(135deg,#3ee6a8,#1fb6d4)`; barra inferior = opção A de `mockups/nav-inferior.html`.
- Supabase região São Paulo; `vercel.json` com `"regions": ["gru1"]`.
- Os motores (`src/motor/**`) são puros: sem I/O, sem `Date.now()`, sem aleatoriedade; mesmas entradas → mesma saída.

## Review Focus

1. **Caso retomado depois de uma atualização do conteúdo** em que perguntas/condições/testes foram removidos ou renomeados — respostas órfãs são ignoradas, o caso abre normalmente e aparece o aviso "o conteúdo foi atualizado desde a última vez" (Tasks 4 e 9).
2. **Salvar sem internet e fechar o app** — ao reabrir com conexão, o caso é sincronizado sem perda; com dois aparelhos, vence a versão de `revisao` maior e o outro aparelho é avisado (Task 8).
3. **Texto ambíguo** ("dor na perna", "dor nas costas", "fraqueza") — o app oferece as regiões/caminhos possíveis em vez de escolher sozinho (Task 6).
4. **Escala preenchida pela metade** — total mostrado como "parcial", sem interpretação final (Task 5).
5. **Todas as respostas "Não sei"** — hipóteses todas "Baixa" com mensagem explicando que faltam dados; os testes da região continuam oferecidos (Task 4).

---

## File Structure

```
conteudo/                                   # FONTE DA VERDADE CLÍNICA (YAML, revisável no git)
  artigos.yaml                              # pmid → {titulo, ano, revista}
  glossario.yaml
  testes/<teste_id>.yaml
  escalas/<escala_id>.yaml
  investigar/<regiao_id>.yaml               # 10 regiões
  avaliar/<area_id>/<diagnostico_id>.yaml   # 6 áreas
  casos-exemplo/<id>.yaml                   # respostas → resultado esperado (testes do motor)
scripts/conteudo/
  validar.ts                                # npm run conteudo:validar
  verificar-pmids.ts                        # npm run conteudo:pmids (rede, só dev)
  compilar.ts                               # npm run conteudo:compilar → public/conteudo/<versao>.json
src/
  conteudo/schema.ts                        # schemas Zod da base + tipos
  conteudo/hash.ts                          # hash estável por item
  conteudo/carregar.ts                      # busca o pacote (cache/SW) no cliente
  motor/expressao.ts, motor/investigacao.ts, motor/escalas.ts, motor/avaliacao.ts, motor/texto.ts
  lib/supabase/{servidor,navegador,admin}.ts
  lib/casos/{tipos.ts, repositorio.ts, fila-offline.ts}
  lib/acesso.ts
  app/ … (rotas — ver tasks)
  components/ … (ver tasks)
supabase/migrations/0001_base.sql, 0002_rls.sql, 0003_auth_hook.sql, 0004_parecidos.sql
supabase/tests/*.test.sql
tests/unit/**, e2e/**
```

## Content Shapes (fixados aqui; `src/conteudo/schema.ts` implementa exatamente isto)

IDs: `snake_case` ASCII, únicos no seu tipo. Todo item tem `id`. Pesos são inteiros de −5 a +5.

```yaml
# artigos.yaml
"12345678": { titulo: "…", ano: 2019, revista: "…" }

# testes/speed.yaml
id: speed
nome: Teste de Speed
sinonimos: ["Speed's test", Speed]
regiao: ombro
como_fazer: "…"
interpretacao: "…"
pesos: { positivo: { tendinopatia_biceps: 3, slap: 1 }, negativo: { tendinopatia_biceps: -2 } }

# escalas/berg.yaml
id: berg
nome: Escala de Equilíbrio de Berg
referencia: "Berg KO et al., 1992"          # texto livre
licenca: livre                               # livre | protegida
fonte_licenca: "…"                           # onde a licença foi verificada (obrigatório)
itens:                                       # proibido quando licenca = protegida
  - { id: sentado_para_em_pe, texto: "…", opcoes: [{ valor: 0, rotulo: "…" }, …] }
faixas: [{ min: 0, max: 20, nivel: alto, interpretacao: "Alto risco de queda" }, …]   # nivel: baixo | moderado | alto | neutro

# investigar/ombro.yaml
id: ombro
nome: Ombro
lados: true                                  # false para coluna/cabeça (lado = central)
palavras_chave: [ombro, manguito, deltoide, escapula, clavicula]
perguntas:
  - id: local_dor
    texto: "Onde a dor é mais forte?"
    porque: "…"
    mostrar_se: null                         # ou Expressao
    opcoes:
      - { id: anterior, rotulo: "Na frente", pesos: { tendinopatia_biceps: 2 } }
      - { id: nao_sei, rotulo: "Não sei", pesos: {} }
      - { id: trauma_deformidade, rotulo: "…", pesos: {}, red_flag: { motivo: "…", orientacao: "…" } }
    pre_resposta: [{ termos: ["na frente", "anterior"], opcao: anterior }]   # opcional, para texto livre
condicoes:
  - id: tendinopatia_biceps
    nome: "Tendinopatia da cabeça longa do bíceps"
    descricao: "…"
    testes: [speed, yergason]
    conduta: [{ id: excentrico_biceps, descricao: "…", pmids: ["12345678"] }]

# Expressao (mostrar_se)
{ resposta: { pergunta: local_dor, em: [anterior, lateral] } } | { todas: [Expressao] } | { alguma: [Expressao] } | { nao: Expressao }

# avaliar/neurologica/avc_subagudo.yaml
id: avc_subagudo
area: neurologica                            # ortopedia | neurologica | cardiorrespiratoria | pelvica | pediatrica | geriatria
nome: "AVC — fase subaguda"
sinonimos: [AVC, AVE, derrame]
seguranca: ["PA > 180/110 mmHg", …]          # sempre visível
etapas:
  - { id: sinais_vitais, titulo: "Sinais vitais", tipo: checklist, itens: ["PA", "FC", "SpO₂", "FR"] }
  - { id: equilibrio, titulo: "Equilíbrio", tipo: escala, escala: berg }
  - { id: marcha, titulo: "Marcha", tipo: medida, medida: { rotulo: "Velocidade em 10 m", unidade: "m/s" } }
objetivos: [{ fase: "Curto prazo", texto: "…" }]
conduta: [{ id: treino_marcha, descricao: "…", pmids: ["…"] }]

# glossario.yaml
- { id: adm, termo: ADM, sinonimos: ["amplitude de movimento"], definicao: "…", contexto: "…" }

# casos-exemplo/ombro_biceps.yaml
regiao: ombro
respostas: { local_dor: anterior, … }
testes: { speed: positivo }
espera: { primeira: tendinopatia_biceps, nivel: alta }
```

---

## Fase 1 — App e motores

### Task 1: Scaffold, tema, logo, ícones e PWA

**Files:**
- Create: projeto Next.js na raiz (preservar `docs/`, `.gitignore`), `vercel.json`, `src/app/layout.tsx`, `src/app/globals.css`, `src/app/manifest.ts`, `src/app/sw.ts`, `src/components/{TemaToggle,Logo,CabecalhoApp}.tsx`, `src/components/icones/{Icone,IconeGradiente}.tsx`, `vitest.config.ts`, `playwright.config.ts`
- Test: `tests/unit/tema.test.tsx`, `tests/unit/icones.test.tsx`

**Interfaces:**
- Produces: tokens CSS `--bg --fg --muted --card --borda --acento(#3ee6a8) --acento-2(#1fb6d4) --verde-agua(#0a8a5f) --gradiente`; `<html data-tema="claro"|"escuro">` (ausente = sistema); `<TemaToggle/>`; `<Logo tamanho?/>`; `<CabecalhoApp acao?: ReactNode/>` (logo à esquerda, ação à direita — usado em todas as telas); `type NomeIcone = 'logo'|'investigar'|'avaliar'|'glossario'|'casos'|'inicio'|'buscar'|'perfil'|'corpo'|'ortopedia'|'neurologica'|'cardiorrespiratoria'|'pelvica'|'pediatrica'|'geriatria'|'alerta'|'video'|'check'`; `<Icone nome tamanho?/>`, `<IconeGradiente nome tamanho?/>` com paths de `mockups/avaliar-paciente.html`, `mockups/nav-inferior.html`, `mockups/icones.html`.

- [ ] **Step 1:** Gerar com `npx create-next-app@latest meufisio-tmp --ts --tailwind --eslint --app --src-dir --import-alias "@/*" --use-npm` fora do repo e mover para a raiz, mesclando `.gitignore` (manter `.superpowers/`). Instalar dependências de teste e `@serwist/next`.
- [ ] **Step 2: Write the failing tests.** `tema.test.tsx`: clique alterna `data-tema` claro↔escuro e salva em `localStorage['meufisio-tema']`; sem valor salvo, `data-tema` fica indefinido. `icones.test.tsx`: cada `NomeIcone` renderiza um `<svg>` com `aria-hidden`; nenhum arquivo em `src/` contém emoji ou símbolo pictográfico (o teste varre `src/**/*.{ts,tsx}` por code points ≥ `0x1F000` e na faixa `0x2600–0x27BF`, o que inclui `⚠` e `✓` — use `<Icone nome="alerta"/>` e `<Icone nome="check"/>`).
- [ ] **Step 3:** Run `npm test -- tema icones` → FAIL.
- [ ] **Step 4:** Implementar. Script inline no `layout.tsx` aplica o tema antes da pintura. `manifest.ts`: `name "MeuFisio"`, `lang "pt-BR"`, `display "standalone"`. Service worker Serwist com precache do app shell e cache-first para `/conteudo/*.json`. `<html lang="pt-BR">`.
- [ ] **Step 5:** Run `npm test` → PASS; `npm run build` → sucesso.
- [ ] **Step 6: Commit** `feat: scaffold com tema, logo, ícones SVG e PWA`

---

### Task 2: Schema, validador e compilador do conteúdo

**Files:**
- Create: `src/conteudo/schema.ts`, `src/conteudo/hash.ts`, `scripts/conteudo/{validar,compilar,verificar-pmids}.ts`, `tests/fixtures/conteudo/**` (base mínima: 1 região, 2 condições, 2 testes, 1 escala livre, 1 escala protegida, 1 diagnóstico, 3 termos, 2 artigos)
- Test: `tests/unit/conteudo-validar.test.ts`, `tests/unit/conteudo-compilar.test.ts`

**Interfaces:**
- Produces (`schema.ts`): schemas Zod e tipos `Artigo`, `Teste`, `Escala`, `Regiao`, `Pergunta`, `Opcao`, `Condicao`, `ItemConduta`, `Diagnostico`, `Etapa`, `TermoGlossario`, `CasoExemplo`, `Expressao`, `AreaId`, e `PacoteConteudo = { versao: string; artigos: Record<string, Artigo>; testes: Record<string, Teste>; escalas: Record<string, Escala>; regioes: Record<string, Regiao>; diagnosticos: Record<string, Diagnostico>; glossario: TermoGlossario[]; hashes: Record<string, string> }`. Chave de `hashes` = ID global do item: `teste:<id>`, `escala:<id>`, `regiao:<id>`, `pergunta:<regiao>.<id>`, `condicao:<regiao>.<id>`, `conduta:<dono>.<id>`, `diagnostico:<id>`, `termo:<id>`.
- Produces (`hash.ts`): `hashItem(obj: unknown): string` — SHA-256 (hex, 16 primeiros caracteres) do JSON do item com chaves ordenadas (inclui todos os campos, pesos também).
- Produces: `validarBase(dir: string): { erros: string[] }` e `compilarBase(dir: string): PacoteConteudo` (versão = 12 primeiros caracteres do hash do pacote inteiro). Scripts npm: `conteudo:validar`, `conteudo:compilar` (grava `public/conteudo/<versao>.json` e `public/conteudo/atual.json` = `{ versao }`), `conteudo:pmids` (consulta `esummary.fcgi` do PubMed para cada PMID de `artigos.yaml` e falha se não existir ou se o título divergir — normalizado sem pontuação/caixa). `npm test` roda `validarBase('conteudo')`; `npm run build` roda validar + compilar antes do `next build`.
- Regras de `validarBase` (cada uma vira mensagem de erro com o arquivo e o ID): schema Zod; IDs duplicados; referências inexistentes (testes de condição, escalas de etapa, PMIDs fora de `artigos.yaml`, condições citadas em pesos, perguntas em `mostrar_se`); condição sem teste ou sem conduta; conduta sem PMID; escala `protegida` com `itens`; escala `livre` sem `itens` ou sem `fonte_licenca`; faixas da escala que não cobrem de 0 ao total máximo sem buracos; pergunta inalcançável (nenhuma combinação das respostas anteriores satisfaz o `mostrar_se`); `casos-exemplo` cujo resultado do motor (Task 4) não bate com `espera`.

- [ ] **Step 1: Write the failing tests.** Fixture válida → `erros = []`. Variações (uma por teste, mutando a fixture em memória): PMID inexistente; teste referenciado que não existe; condição sem conduta; escala protegida com itens; faixas com buraco (0–20, 22–56); pergunta com `mostrar_se` impossível (`em: [opcao_que_nao_existe]`); ID duplicado — cada uma produz exatamente uma mensagem contendo o ID culpado. `compilarBase` da fixture: `versao` estável entre duas execuções; mudar um texto muda `versao` e só o `hashes` daquele item.
- [ ] **Step 2:** Run `npm test -- conteudo` → FAIL.
- [ ] **Step 3:** Implementar (a regra de `casos-exemplo` entra como chamada a `avaliarCasoExemplo` exportada pela Task 4 — até lá, deixar o validador aceitar uma função injetada e a Task 4 conectar).
- [ ] **Step 4:** Run → PASS.
- [ ] **Step 5: Commit** `feat: schema, validação e compilação da base de conhecimento`

---

### Task 3: Banco, RLS, convites e hook de cadastro

**Files:**
- Create: `supabase/config.toml` (`npx supabase init`), `supabase/migrations/0001_base.sql`, `0002_rls.sql`, `0003_auth_hook.sql`, `supabase/tests/{rls,cadastro}.test.sql`, `src/lib/supabase/{servidor,navegador,admin}.ts`

**Interfaces:**
- Produces (tabelas; `criado_em timestamptz default now()` em todas):
  - `perfis(id uuid pk → auth.users, nome_exibicao text, plano text not null default 'gratuito', papel text not null default 'estudante' check in ('estudante','revisor','admin'), termos_aceitos_em timestamptz)` — criado por trigger.
  - `config_app(chave text pk, valor jsonb not null)` — semente `('cadastro_publico', 'false')`.
  - `convites(codigo text pk, criado_por uuid, email text null, usado_por uuid null, usado_em timestamptz null, expira_em timestamptz not null)`.
  - `liberacoes(item text pk, liberado bool not null default false)` — `item` = `area:<area_id>` ou `regiao:<regiao_id>`.
  - `revisoes(item text pk, hash text not null, revisado_por uuid, revisado_em timestamptz)` — item = ID global (Task 2).
  - `sugestoes(id uuid pk default gen_random_uuid(), item text not null, texto text not null check (char_length(texto) between 3 and 2000), autor uuid not null, aplicada bool not null default false)`.
  - `videos(teste_id text pk, youtube_id text not null check (youtube_id ~ '^[A-Za-z0-9_-]{11}$'), atualizado_por uuid)`.
  - `casos(id uuid pk, usuario_id uuid not null, numero int not null, tipo text check in ('investigacao','avaliacao'), sexo text check in ('M','F','outro') null, idade int check (idade between 0 and 120) null, queixa text not null default '' check (char_length(queixa) <= 1000), regiao_id text null, lado text null check in ('direito','esquerdo','central'), diagnostico_id text null, estado jsonb not null, resultado jsonb null, versao_conteudo text not null, status text not null default 'em_investigacao' check in ('em_investigacao','confirmado'), principal_id text null, hipotese_final text null, red_flag bool not null default false, anotacoes text not null default '' check (char_length(anotacoes) <= 5000), revisao int not null default 1, atualizado_em timestamptz not null default now(), unique(usuario_id, numero))` + `queixa_tsv tsvector generated always as (to_tsvector('portuguese', queixa)) stored` com índice GIN; `numero` atribuído por trigger (max+1 por usuário).
- RLS: casos só do dono (select/insert/update/delete); `revisoes`, `videos`, `liberacoes`, `config_app` legíveis por autenticados e graváveis só por `revisor`/`admin` (`config_app` e `liberacoes` só `admin`); `sugestoes`: insert por `revisor`/`admin`, select por `admin` e pelo autor; `convites` só `admin` (via service role no servidor).
- `0003_auth_hook.sql`: função `hook_antes_de_criar_usuario(event jsonb) returns jsonb` (Supabase *Before User Created* hook, habilitada em `config.toml`): permite se `config_app.cadastro_publico = true`, ou se `event->user->user_metadata->>'convite'` é um convite não usado, não expirado e (se `email` preenchido) com o mesmo e-mail; caso contrário retorna erro `"Cadastro apenas por convite."`. Trigger `after insert` em `auth.users` marca o convite como usado e cria o perfil.
- Clientes TS: `criarClienteServidor()`, `criarClienteNavegador()`, `criarClienteAdmin()` (service role, só servidor).

- [ ] **Step 1: Write the failing tests** (pgTAP). `rls.test.sql`: usuário B não lê/altera casos de A; estudante não grava `revisoes`/`videos`; revisor grava `revisoes`/`videos`/`sugestoes` mas não `liberacoes`/`config_app`; `numero` vira 1, 2, 3 por usuário; `youtube_id` inválido é rejeitado. `cadastro.test.sql`: com `cadastro_publico=false`, hook rejeita sem convite, rejeita convite expirado, rejeita convite usado, rejeita convite com e-mail diferente, aceita convite válido; com `true`, aceita sem convite; após inserir o usuário, convite fica com `usado_por` e o perfil existe com `plano='gratuito'`, `papel='estudante'`.
- [ ] **Step 2:** Run `npx supabase start && npx supabase test db` → FAIL.
- [ ] **Step 3:** Implementar migrations e clientes.
- [ ] **Step 4:** Run `npx supabase db reset && npx supabase test db` → PASS.
- [ ] **Step 5: Commit** `feat: banco, RLS, convites e hook de cadastro`

---

### Task 4: Motor de investigação

**Files:**
- Create: `src/motor/expressao.ts`, `src/motor/investigacao.ts`; Modify: `scripts/conteudo/validar.ts` (conectar `avaliarCasoExemplo`)
- Test: `tests/unit/motor-investigacao.test.ts`

**Interfaces:**
- Consumes: tipos da Task 2.
- Produces:

```ts
type ResultadoTeste = 'positivo' | 'negativo' | 'nao_realizado';
type EstadoInvestigacao = {
  regiaoId: string; lado: 'direito'|'esquerdo'|'central'|null;
  respostas: Record<string, string>;            // perguntaId → opcaoId
  testes: Record<string, ResultadoTeste>;       // testeId → resultado
  alertasVistos: string[];                       // perguntaId.opcaoId dos red flags já confirmados
  encerrado: boolean;                            // estudante pediu o resultado
};
type Hipotese = { condicaoId: string; nome: string; nivel: 'alta'|'media'|'baixa'; pontos: number };
type Alerta = { chave: string; motivo: string; orientacao: string };
type PassoInvestigacao =
  | { tipo: 'pergunta'; pergunta: Pergunta }
  | { tipo: 'alerta'; alerta: Alerta }
  | { tipo: 'testes'; testes: Teste[] }
  | { tipo: 'resultado' };
avaliarExpressao(e: Expressao | null, respostas: Record<string,string>): boolean;
limparOrfaos(estado: EstadoInvestigacao, pacote: PacoteConteudo): { estado: EstadoInvestigacao; removidos: number };
pontuar(estado, pacote): Record<string, number>;
classificar(pontos: Record<string, number>, regiao: Regiao): Hipotese[];
proximoPasso(estado, pacote): PassoInvestigacao;
resultadoInvestigacao(estado, pacote): { hipoteses: Hipotese[]; alertas: Alerta[]; conduta: { condicaoId: string; itens: (ItemConduta & { artigos: Artigo[] })[] }[]; encaminhar: boolean; dadosInsuficientes: boolean };
avaliarCasoExemplo(c: CasoExemplo, pacote): string | null;   // null = ok; senão mensagem
```
- Regras (fixadas):
  - `pontuar`: soma `pesos` das opções respondidas + `pesos.positivo`/`pesos.negativo` dos testes realizados. Condições sem pontos = 0.
  - `classificar`: ordena por pontos desc, desempate pela ordem no YAML; `max` = maior pontuação. Se `max <= 0` → todas `baixa`. Senão: `alta` se `p >= 0.75*max`; `media` se `p >= 0.4*max` e `p > 0`; senão `baixa`. Retorna no máximo 5.
  - `proximoPasso`, nesta ordem: (1) red flag respondido e não presente em `alertasVistos` → `alerta`; (2) se `!encerrado`, primeira pergunta da ordem do YAML não respondida cujo `mostrar_se` é verdadeiro → `pergunta`; (3) se `!encerrado`, testes das condições `alta`/`media` não presentes em `estado.testes` (ordem: condição, depois ordem de `testes`; sem repetição; no máximo 3; sem condições `alta`/`media`, usa todas as condições na ordem do YAML) → `testes`; (4) `resultado`.
  - `resultadoInvestigacao`: `encaminhar = alertas.length > 0`; com `encaminhar`, `conduta = []`; senão conduta das condições `alta` (ou só a primeira, se nenhuma for `alta` e houver pontos). `dadosInsuficientes = max <= 0`.
  - `limparOrfaos` remove respostas cuja pergunta/opção não existe mais e testes inexistentes.

- [ ] **Step 1: Write the failing tests** com a fixture da Task 2: `avaliarExpressao` para `resposta/todas/alguma/nao`; pergunta com `mostrar_se` falso é pulada; caminho completo de `casos-exemplo` da fixture produz a `primeira` e o `nivel` esperados; resposta com `red_flag` → próximo passo `alerta`, e após adicionar a chave em `alertasVistos` segue para a próxima pergunta; resultado com alerta tem `encaminhar=true` e `conduta=[]`; todas as respostas `nao_sei` → todas `baixa`, `dadosInsuficientes=true`, e `proximoPasso` ainda oferece `testes` antes do `resultado` (sem condições `alta`/`media`, oferece os primeiros testes das condições na ordem do YAML, no máximo 3 — esta regra também vale no código); `limparOrfaos` remove `{pergunta_removida: 'x'}` e conta `removidos=1`; mesmas entradas em duas chamadas → resultados idênticos (`toEqual`); nenhuma saída contém `%`.
- [ ] **Step 2:** Run `npm test -- motor-investigacao` → FAIL.
- [ ] **Step 3:** Implementar e conectar `avaliarCasoExemplo` ao validador.
- [ ] **Step 4:** Run `npm test` → PASS.
- [ ] **Step 5: Commit** `feat: motor determinístico de investigação`

---

### Task 5: Motor de escalas e de avaliação

**Files:**
- Create: `src/motor/escalas.ts`, `src/motor/avaliacao.ts`
- Test: `tests/unit/motor-avaliacao.test.ts`

**Interfaces:**
- Produces:

```ts
calcularEscala(escala: Escala, respostas: Record<string, number>): { total: number; maximo: number; respondidos: number; completo: boolean; faixa: Faixa | null };
type EstadoAvaliacao = { diagnosticoId: string; etapas: Record<string, { checklist?: Record<string, boolean>; escala?: Record<string, number>; medida?: number | null; observacao?: string }>; concluido: boolean };
progressoAvaliacao(estado, pacote): { etapas: { id: string; titulo: string; status: 'feita'|'atual'|'pendente' }[]; atualId: string | null };
resumoAvaliacao(estado, pacote): { escalas: { escalaId: string; nome: string; total: number; maximo: number; completo: boolean; interpretacao: string | null }[]; medidas: { rotulo: string; valor: number; unidade: string }[]; objetivos: Diagnostico['objetivos']; conduta: (ItemConduta & { artigos: Artigo[] })[]; seguranca: string[] };
```
- Regras: `faixa` só quando `completo` (todos os itens respondidos); valores fora das opções do item são ignorados; escala `protegida` → `{ total: 0, maximo: 0, respondidos: 0, completo: false, faixa: null }` e a UI mostra só nome + referência. Etapa `feita` = checklist com algum item marcado, escala completa ou medida preenchida; `atual` = primeira não feita.

- [ ] **Step 1: Write the failing tests:** escala fixture (3 itens 0–4, faixas 0–5 alto / 6–9 moderado / 10–12 baixo): respostas `{a:4,b:4,c:3}` → total 11, `completo`, faixa "baixo"; só 2 itens → `completo=false`, `faixa=null`; valor 7 num item 0–4 é ignorado; escala protegida → zeros e `faixa=null`; `progressoAvaliacao` marca etapas feita/atual/pendente na ordem; `resumoAvaliacao` inclui `seguranca` do diagnóstico e conduta com artigos resolvidos.
- [ ] **Step 2:** Run `npm test -- motor-avaliacao` → FAIL.
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** Run → PASS.
- [ ] **Step 5: Commit** `feat: motores de escalas e de avaliação guiada`

---

### Task 6: Interpretação do texto livre

**Files:**
- Create: `src/motor/texto.ts`
- Test: `tests/unit/motor-texto.test.ts`

**Interfaces:**
- Produces: `normalizar(t: string): string` (minúsculas, sem acentos, pontuação → espaço, espaços colapsados); `interpretarTexto(texto: string, pacote: PacoteConteudo): { caminho: 'investigar'|'avaliar'|'ambiguo'|'desconhecido'; regioes: string[]; lado: 'direito'|'esquerdo'|null; diagnosticos: string[]; preRespostas: Record<string, string>; reconhecidos: string[] }`.
- Regras: regiões casam por `palavras_chave` + `nome` da região (palavra inteira, normalizado); diagnósticos por `nome` + `sinonimos`; lado por `direit*`/`esquerd*`. Uma região e nenhum diagnóstico → `investigar`; um diagnóstico e nenhuma região → `avaliar`; mais de uma região, mais de um diagnóstico, ou ambos → `ambiguo` (a UI oferece as opções); nada → `desconhecido`. Termos genéricos mapeados para várias regiões no próprio código: `perna → [quadril, joelho, tornozelo_pe]`, `costas → [toracica, lombar]`, `braco → [ombro, cotovelo]`, `pescoco → [cervical]`. `preRespostas` só com `pre_resposta` das perguntas da região escolhida (quando `caminho = investigar`).

- [ ] **Step 1: Write the failing tests** (fixture com regiões ombro, joelho, lombar, toracica e diagnóstico `avc_subagudo` com sinônimo "AVC"): "Dor no OMBRO direito ao levantar o braço" → `investigar`, `['ombro']`, lado `direito`; "paciente pós AVC" → `avaliar`, `['avc_subagudo']`; "dor nas costas" → `ambiguo`, regiões `['toracica','lombar']`; "dor na perna" → `ambiguo` com as três; "cansaço" → `desconhecido`; texto com "na frente" e pergunta com `pre_resposta` → `preRespostas = { local_dor: 'anterior' }`; acentos e maiúsculas não importam.
- [ ] **Step 2:** Run `npm test -- motor-texto` → FAIL.
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** Run → PASS.
- [ ] **Step 5: Commit** `feat: interpretação do texto livre por palavras-chave`

---

### Task 7: Cadastro, login, convites e termos

**Files:**
- Create: `src/lib/acesso.ts`, `src/middleware.ts`, `src/app/(auth)/{entrar,cadastrar,recuperar}/page.tsx`, `src/app/auth/confirmar/route.ts`, `src/app/{termos,privacidade}/page.tsx`, `src/app/(app)/admin/convites/page.tsx`, `src/app/(app)/admin/convites/acoes.ts`
- Test: `tests/unit/acesso.test.ts`, `tests/unit/convites.test.ts`, `e2e/acesso.spec.ts`

**Interfaces:**
- Produces: `destinoDeAcesso(estado: { logado: boolean; emailConfirmado: boolean; termosAceitos: boolean }, caminho: string): string | null` (rotas públicas: `/entrar`, `/cadastrar`, `/recuperar`, `/auth/confirmar`, `/termos`, `/privacidade`; não logado → `/entrar`; e-mail não confirmado → `/entrar?confirme=1`; logado sem termos → `/termos?aceitar=1`; logado completo em `/entrar` ou `/cadastrar` → `/`); `gerarCodigoConvite(): string` (8 caracteres do alfabeto `ABCDEFGHJKMNPQRSTUVWXYZ23456789`); server actions admin `criarConvite({ email?: string; diasValidade: number })` (padrão 14 dias) → `{ codigo, link }` onde `link = <SITE_URL>/cadastrar?convite=<codigo>`, `listarConvites()`, `definirCadastroPublico(v: boolean)`, `definirPapel(usuarioId, papel)`.
- Cadastro: campo "Código de convite" (preenchido pelo link; oculto se `cadastro_publico`), enviado em `options.data.convite`; erro do hook exibido como "Cadastro apenas por convite. Peça um convite a quem te indicou o MeuFisio.". Aceite dos termos e da privacidade por checkbox obrigatório; ao confirmar o e-mail, grava `termos_aceitos_em`. Termos/privacidade com texto-base em português e comentário `{/* revisar com advogado de LGPD antes de vender */}`.

- [ ] **Step 1: Write the failing tests.** `acesso.test.ts`: as 6 transições acima. `convites.test.ts`: `gerarCodigoConvite()` tem 8 caracteres só do alfabeto (1000 amostras, nenhum `O`,`0`,`I`,`1`,`L`); ação chamada por não-admin → erro de permissão. `e2e/acesso.spec.ts` (Supabase local): sem convite, cadastro mostra a mensagem de convite; com link de convite, cadastra, confirma pelo Inbucket, cai em `/`.
- [ ] **Step 2:** Run `npm test -- acesso convites` → FAIL.
- [ ] **Step 3:** Implementar (middleware devolve 401 JSON em `/api/*`).
- [ ] **Step 4:** Run unit + `npm run test:e2e -- acesso` → PASS.
- [ ] **Step 5: Commit** `feat: cadastro por convite, login e termos`

---

### Task 8: Casos — repositório, sincronização e fila offline

**Files:**
- Create: `src/lib/casos/tipos.ts`, `src/lib/casos/repositorio.ts`, `src/lib/casos/fila-offline.ts`, `src/app/api/casos/[casoId]/route.ts`, `supabase/migrations/0004_parecidos.sql`, `supabase/tests/parecidos.test.sql`
- Test: `tests/unit/fila-offline.test.ts`, `tests/unit/api-casos.test.ts`

**Interfaces:**
- Produces (`tipos.ts`): `type CasoLocal = { id: string; tipo: 'investigacao'|'avaliacao'; sexo; idade; queixa: string; regiaoId; lado; diagnosticoId; estado: EstadoInvestigacao | EstadoAvaliacao; resultado: unknown | null; versaoConteudo: string; status; principalId: string | null; hipoteseFinal: string | null; redFlag: boolean; anotacoes: string; revisao: number; atualizadoEm: string }` (`id` = `crypto.randomUUID()` no cliente).
- `PUT /api/casos/:id` body `CasoLocal` → upsert. Conflito: se o servidor tem `revisao` maior que a enviada, responde `409 { atual: CasoLocal }` e **não** grava. Caso contrário grava com `revisao = enviada` e responde `200 { numero }`. Validação Zod (limites do Task 3) → 400.
- `fila-offline.ts`: `salvarLocal(caso: CasoLocal): Promise<void>` (IndexedDB `meufisio-casos`, incrementa `revisao`, marca pendente), `obterLocal(id)`, `listarPendentes()`, `sincronizar(enviar: (c: CasoLocal) => Promise<Response>): Promise<{ enviados: number; conflitos: CasoLocal[] }>` — envia em ordem, remove pendência em 200, guarda o `atual` do 409 como conflito e substitui a cópia local por ele; erro de rede para e mantém pendentes. Dispara `sincronizar` no evento `online` e ao abrir o app.
- `0004_parecidos.sql`: `casos_parecidos(p_texto text, p_regiao text, p_principal text, p_excluir uuid, p_limite int default 3) returns table(id uuid, numero int, queixa text, hipotese_final text, status text, regiao_id text, lado text, criado_em timestamptz, pontuacao real)` — só do `auth.uid()`; `pontuacao = 0.5*(regiao_id = p_regiao)::int + 0.3*(principal_id = p_principal)::int + 0.2*ts_rank(queixa_tsv, plainto_tsquery('portuguese', p_texto))` (normalizado ≤ 1); retorna os com `pontuacao >= 0.35`, ordenados desc. `GET /api/casos/parecidos?texto=&regiao=&principal=&excluir=` chama a RPC; `texto` com menos de 4 caracteres e sem `regiao` → `{ casos: [] }`.
- Repositório (servidor): `listarCasos({ busca?, regiaoId?, area? })` (busca em `queixa_tsv`, `hipotese_final`, e nomes de testes via `estado`), `obterCaso(id)`, `atualizarCampos(id, Partial<{ status; hipoteseFinal; anotacoes }>)` (incrementa `revisao`).

- [ ] **Step 1: Write the failing tests.** `fila-offline.test.ts` (com `fake-indexeddb`): salvar duas vezes incrementa `revisao` 1→2; `sincronizar` com `enviar` devolvendo 200 esvazia pendentes; com rede falhando mantém pendentes e `enviados=0`; com 409 substitui a cópia local pelo `atual` e retorna em `conflitos`. `api-casos.test.ts`: sem sessão 401; `revisao` menor que a do servidor → 409 com `atual`; idade 130 → 400; caso de outro usuário → 404 (RLS). pgTAP `parecidos.test.sql`: caso de mesma região e mesma hipótese vem antes de caso só com texto parecido; casos de outro usuário nunca aparecem; abaixo do limiar não aparece.
- [ ] **Step 2:** Run `npm test -- fila-offline api-casos` e `npx supabase test db` → FAIL.
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** Run → PASS.
- [ ] **Step 5: Commit** `feat: casos com sincronização offline e busca de parecidos`

---

### Task 9: Shell, página inicial e busca

**Files:**
- Create: `src/conteudo/carregar.ts`, `src/components/{NavInferior,AvisoPrivacidade,SeloRevisao,EmBreve,CartaoCasoParecido}.tsx`, `src/app/(app)/layout.tsx`, `src/app/(app)/page.tsx`, `src/app/(app)/buscar/page.tsx`, `src/app/(app)/perfil/page.tsx`, `src/lib/liberacoes.ts`
- Test: `tests/unit/inicio.test.tsx`, `tests/unit/liberacoes.test.ts`

**Interfaces:**
- Consumes: `interpretarTexto` (Task 6), `GET /api/casos/parecidos` (Task 8), `CabecalhoApp`, ícones (Task 1).
- Produces: `usePacoteConteudo(): { pacote: PacoteConteudo | null; carregando: boolean }` (lê `/conteudo/atual.json` e depois `/conteudo/<versao>.json`; offline usa o cache do SW); `useLiberacoes(): { liberado(item: string): boolean; revisado(itemGlobal: string, hashAtual: string): boolean }` (lê `liberacoes`, `revisoes`, papel do usuário; `revisor`/`admin` → `liberado` sempre `true`; `revisado` só se `revisoes.hash === hashAtual`); `<SeloRevisao item hash/>` ("conteúdo em revisão" quando não revisado); `<EmBreve/>`; `<AvisoPrivacidade/>`; `<NavInferior ativa: 'inicio'|'buscar'|'casos'|'perfil'/>` — opção A de `mockups/nav-inferior.html`.
- Página inicial (layout `mockups/avaliar-paciente.html` tela 1): `CabecalhoApp`, "Olá, {nome}" + "Qual é o caso de hoje?", busca com botão do mapa do corpo, `AvisoPrivacidade`, cartões **Investigar caso** e **Avaliar paciente**, atalhos **Glossário** e **Meus casos**. Ao enviar a busca: `investigar` → `/investigar/novo?texto=…`; `avaliar` → `/avaliar/<diagnosticoId>?texto=…`; `ambiguo` → lista de botões das opções; `desconhecido` → "Não reconheci a região. Toque no corpo ou escolha a área." com os dois caminhos. Enquanto digita (debounce 400 ms), se `interpretarTexto` achar região, consulta `parecidos` e mostra `CartaoCasoParecido` ("Você teve um caso parecido há N dias", Ver caso / Comparar / Novo caso).
- `/buscar`: um campo; resultados em duas seções, **Glossário** (termos por `termo`/`sinonimos`, normalizado) e **Meus casos** (via `listarCasos({busca})`).
- `/perfil`: e-mail, plano, tema, sair; links admin (Convites, Liberações, Revisão) conforme papel.

- [ ] **Step 1: Write the failing tests.** `liberacoes.test.ts`: estudante com `regiao:ombro` não liberado → `liberado=false`; revisor → `true`; `revisado` falso quando o hash salvo difere do atual. `inicio.test.tsx` (pacote fixture, fetch mockado, timers falsos): "dor nas costas" + enviar mostra botões "Coluna torácica" e "Coluna lombar"; "pós AVC" navega para `/avaliar/avc_subagudo?…`; digitar "dor no ombro direito" e avançar 400 ms chama `parecidos` uma vez e mostra "Você teve um caso parecido há 12 dias"; aviso de privacidade visível; nav com "Início" ativo.
- [ ] **Step 2:** Run `npm test -- inicio liberacoes` → FAIL.
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** Run → PASS.
- [ ] **Step 5: Commit** `feat: página inicial, busca unificada e liberações`

---

### Task 10: Tela "Investigar caso"

**Files:**
- Create: `src/app/(app)/investigar/[casoId]/page.tsx`, `src/components/{MapaCorpo,CartaoPergunta,GavetaHipoteses,CartaoTestes,AlertaRedFlag,ResultadoInvestigacao,FichaPaciente,VideoYoutube}.tsx`
- Test: `tests/unit/mapa-corpo.test.tsx`, `tests/unit/investigar-tela.test.tsx`

**Interfaces:**
- Consumes: motor (Task 4), `interpretarTexto` (Task 6), fila offline (Task 8), liberações/selos (Task 9), `videos` (Task 3).
- Produces: `<MapaCorpo vista: 'frente'|'costas'; selecionado?: { regiaoId; lado }; regioesLiberadas: (id: string) => boolean; aoSelecionar(sel: { regiaoId: string; lado: 'direito'|'esquerdo'|'central' }): void/>` — silhueta de `mockups/mapa-corpo-v2.html` com áreas tocáveis (≥ 44×44 px) para as 10 regiões (`cabeca_atm`, `cervical`, `toracica`, `lombar`, `ombro`, `cotovelo`, `punho_mao`, `quadril`, `joelho`, `tornozelo_pe`); região não liberada mostra `EmBreve` ao tocar; ponto pulsante + rótulo (ex.: "Ombro D").
- `/investigar/novo?texto=&regiao=&lado=`: cria `CasoLocal` (tipo `investigacao`, `queixa = texto`, `estado` com `preRespostas`) e redireciona para `/investigar/<id>`; sem região, mostra o mapa primeiro.
- Tela (layout `mockups/mapa-corpo-v2.html`): `CabecalhoApp` com ação "Salvar"; `FichaPaciente` (sexo, idade — puláveis) antes da primeira pergunta; renderiza `proximoPasso`: `CartaoPergunta` (texto, "por que perguntamos" recolhível, opções em botões, botão "Ver resultado agora" que seta `encerrado`); `AlertaRedFlag` (modal com motivo/orientação e botão "Entendi" que adiciona a chave em `alertasVistos`); `CartaoTestes` (cada teste: nome, como fazer, interpretação, `VideoYoutube` via `youtube-nocookie.com/embed/<id>` se houver vídeo, botões Positivo/Negativo/Não fiz); `GavetaHipoteses` (gaveta inferior, níveis Alta/Média/Baixa, frase obrigatória da Global Constraint, `SeloRevisao` por condição); `ResultadoInvestigacao` (hipóteses; com `encaminhar`, bloco destacado **"Encaminhar / discutir com o preceptor"** no lugar da conduta; senão conduta com artigos — título, ano, link `https://pubmed.ncbi.nlm.nih.gov/<pmid>/`; com `dadosInsuficientes`, "Faltam dados para sugerir hipóteses — tente os testes da região ou converse com seu preceptor"). Cada resposta chama `salvarLocal` + `sincronizar`. Ao abrir um caso cuja `versaoConteudo` difere do pacote atual: `limparOrfaos`, recalcula e mostra "O conteúdo foi atualizado desde a última vez." quando `removidos > 0` ou o resultado mudar. Ao salvar com resultado: `principalId` = primeira hipótese, `hipoteseFinal` = nome dela, `redFlag` = `encaminhar`.

- [ ] **Step 1: Write the failing tests.** `mapa-corpo.test.tsx`: tocar no ombro direito (frente) chama `aoSelecionar({regiaoId:'ombro',lado:'direito'})` e mostra "Ombro D"; costas + lombar → `{regiaoId:'lombar',lado:'central'}`; região não liberada mostra "em breve" e não chama `aoSelecionar`. `investigar-tela.test.tsx` (pacote fixture, IndexedDB falso): responder uma opção grava localmente e avança; opção com red flag abre o alerta e "Entendi" segue; resultado com red flag mostra "Encaminhar / discutir com o preceptor" e nenhuma conduta; resultado normal mostra artigo com link PubMed; gaveta mostra "Alta" e nunca "%"; caso salvo com `versaoConteudo` antiga e resposta órfã mostra "O conteúdo foi atualizado desde a última vez.".
- [ ] **Step 2:** Run `npm test -- mapa-corpo investigar-tela` → FAIL.
- [ ] **Step 3:** Implementar (claro e escuro).
- [ ] **Step 4:** Run → PASS.
- [ ] **Step 5: Commit** `feat: tela de investigação com mapa do corpo, testes e resultado`

---

### Task 11: Tela "Avaliar paciente"

**Files:**
- Create: `src/app/(app)/avaliar/page.tsx`, `src/app/(app)/avaliar/[diagnosticoId]/page.tsx`, `src/app/(app)/avaliar/caso/[casoId]/page.tsx`, `src/components/{SeletorArea,ListaDiagnosticos,BarraSeguranca,RoteiroEtapas,EtapaEscala,EtapaChecklist,EtapaMedida,TotalEscala,ResumoAvaliacao}.tsx`
- Test: `tests/unit/avaliar-tela.test.tsx`

**Interfaces:**
- Consumes: motores de escala/avaliação (Task 5), fila offline (Task 8), liberações (Task 9).
- Produces/Comportamento (layout `mockups/avaliar-paciente.html` telas 2 e 3): `/avaliar` mostra `SeletorArea` com as 6 áreas (ícones SVG da Task 1; não liberadas → `EmBreve`) e, ao escolher, `ListaDiagnosticos` com busca por `nome`/`sinonimos`. `/avaliar/<diagnosticoId>` cria `CasoLocal` tipo `avaliacao` e redireciona para `/avaliar/caso/<id>`. Tela do caso: `CabecalhoApp` (ação "Salvar"), subtítulo `"<diagnóstico> · <sexo>, <idade>a"`, `BarraSeguranca` fixa no topo com "Interrompa e avise o preceptor se:" + itens `seguranca`; `RoteiroEtapas` (feita/atual/pendente); etapa atual renderizada por tipo — `EtapaEscala` (um item por vez, botões com os valores e rótulo do valor escolhido, navegação anterior/próximo; escala protegida mostra "Escala protegida por direitos autorais — consulte: <referencia>" e campo numérico opcional "Total obtido" sem interpretação), `EtapaChecklist`, `EtapaMedida`; `TotalEscala` sempre visível na etapa de escala ("Parcial" quando incompleta, faixa quando completa, ex. "38/56 · Risco de queda moderado"). Botão "Concluir avaliação" → `ResumoAvaliacao` (escalas, medidas, objetivos, conduta com artigos, `SeloRevisao`) e campo de observação com `AvisoPrivacidade`.

- [ ] **Step 1: Write the failing test** `avaliar-tela.test.tsx` (pacote fixture): área não liberada mostra "em breve"; buscar "AVC" lista `AVC — fase subaguda`; barra de segurança mostra os itens; responder 2 de 3 itens mostra "Parcial"; responder o 3º mostra a interpretação da faixa; escala protegida não mostra itens e mostra a referência; concluir mostra objetivos e conduta com link PubMed.
- [ ] **Step 2:** Run `npm test -- avaliar-tela` → FAIL.
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** Run → PASS.
- [ ] **Step 5: Commit** `feat: avaliação guiada com escalas calculadas e segurança`

---

### Task 12: Meus casos, comparar e glossário

**Files:**
- Create: `src/app/(app)/casos/page.tsx`, `src/app/(app)/casos/[casoId]/page.tsx`, `src/app/(app)/casos/comparar/page.tsx`, `src/app/(app)/casos/acoes.ts`, `src/components/ListaCasos.tsx`, `src/app/(app)/glossario/page.tsx`
- Test: `tests/unit/casos.test.tsx`, `tests/unit/glossario.test.tsx`

**Interfaces:**
- Consumes: repositório (Task 8), motores (Tasks 4–5), selos (Task 9).
- Produces: server actions `alterarStatus(id, status)`, `definirHipoteseFinal(id, texto)`, `salvarAnotacoes(id, texto)`.
- Lista (layout `mockups/meus-casos.html` tela 2): busca, filtros por tipo (Investigação/Avaliação) e por região/área (só as presentes) com "Todos · N"; cartão com ícone da região/área, título = `hipoteseFinal` ou diagnóstico ou `queixa`, meta `Caso #<numero> · <sexo>, <idade>a · <região ou área> · há <tempo>`, etiquetas **Confirmado**/**Em investigação**, **Encaminhado** quando `redFlag`, e casos pendentes de sincronização com "não sincronizado". Detalhe (tela 3): ficha, hipótese final editável, status alternável, respostas e testes (Positivo verde/Negativo vermelho) ou escalas com totais, resultado/conduta com artigos, anotações (autosave 800 ms + `AvisoPrivacidade`), "Continuar" → tela do caminho certo. Comparar: `?a=<id>&texto=<queixa>` (caso salvo × nova queixa, com "Investigar este novo caso") e `?a=&b=` (dois casos lado a lado).
- Glossário: busca normalizada por `termo`/`sinonimos`, lista alfabética com índice de letras, cartão com definição, contexto e `SeloRevisao`.

- [ ] **Step 1: Write the failing tests.** `casos.test.tsx`: filtro "Avaliação" esconde investigações; caso com `redFlag` mostra "Encaminhado"; anotações com 800 ms chamam `salvarAnotacoes` uma vez; nenhum texto de nome de paciente na meta (só sexo/idade). `glossario.test.tsx`: buscar "amplitude" encontra o termo "ADM" pelo sinônimo; "adm" e "ÁDM" dão o mesmo resultado.
- [ ] **Step 2:** Run `npm test -- casos glossario` → FAIL.
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** Run → PASS.
- [ ] **Step 5: Commit** `feat: Meus casos, comparação e glossário`

---

### Task 13: Painel de revisão e administração

**Files:**
- Create: `src/app/(app)/admin/revisao/page.tsx`, `src/app/(app)/admin/revisao/acoes.ts`, `src/app/(app)/admin/liberacoes/page.tsx`, `src/app/(app)/admin/sugestoes/page.tsx`, `src/components/BotaoRevisao.tsx`
- Test: `tests/unit/revisao.test.ts`

**Interfaces:**
- Consumes: tabelas da Task 3, `hashes` do pacote (Task 2).
- Produces: `extrairIdYoutube(url: string): string | null` (aceita `youtube.com/watch?v=`, `youtu.be/`, `youtube.com/shorts/`, `youtube.com/embed/`, `youtube-nocookie.com/embed/`; outros domínios → `null`); server actions (papel exigido): `marcarRevisado(item, hash)` e `desmarcarRevisado(item)` (revisor), `enviarSugestao(item, texto)` (revisor), `definirVideo(testeId, url)` (revisor), `marcarSugestaoAplicada(id)` (admin), `definirLiberacao(item, liberado)` (admin).
- `BotaoRevisao`: aparece só para revisor/admin junto de cada pergunta, condição, item de conduta, teste, escala, diagnóstico e termo nas telas normais, com "Marcar como revisado" e "Sugerir correção".
- `/admin/revisao`: progresso por área/região (itens revisados / total, usando `hashes` do pacote atual), lista dos não revisados com link para a tela onde aparecem, e lista de testes sem vídeo com campo de URL. `/admin/liberacoes`: interruptor por área (`area:<id>`) e por região de ortopedia (`regiao:<id>`) mostrando o percentual revisado; aviso ao liberar com menos de 100%. `/admin/sugestoes`: lista com item, texto, autor, botão "Aplicada".

- [ ] **Step 1: Write the failing test:** `extrairIdYoutube` para os 5 formatos → `dQw4w9WgXcQ`; `https://vimeo.com/1` → `null`; `marcarRevisado` chamado por estudante → erro de permissão; item marcado com hash antigo aparece como não revisado no cálculo de progresso.
- [ ] **Step 2:** Run `npm test -- revisao` → FAIL.
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** Run → PASS.
- [ ] **Step 5: Commit** `feat: painel de revisão, vídeos, sugestões e liberações`

---

### Task 14: E2E do fluxo principal, README e deploy

**Files:**
- Create: `README.md`, `.env.example`, `e2e/fluxo.spec.ts`

**Interfaces:**
- `.env.example`: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `NEXT_PUBLIC_SITE_URL`. (Nenhuma chave de IA.)

- [ ] **Step 1:** `e2e/fluxo.spec.ts` (Supabase local, base fixture compilada): admin cria convite → estudante cadastra pelo link → confirma e-mail → página inicial → "dor no ombro direito" → responde perguntas → registra teste positivo → vê resultado com artigo → salva → aparece em Meus casos → nova busca parecida mostra "Você teve um caso parecido"; avaliação: "AVC" → completa uma escala → vê interpretação → conclui; modo avião (Playwright `context.setOffline(true)`) durante uma resposta, depois online → caso sincronizado.
- [ ] **Step 2:** Run `npm run test:e2e` → PASS; `npm test` → PASS; `npx supabase test db` → PASS; `npm run build` → sucesso.
- [ ] **Step 3:** README: setup local (Docker, `supabase start`, seed), comandos de conteúdo, como criar o primeiro admin (SQL `update perfis set papel='admin' where id=…`), como dar papel `revisor` à estudante, deploy (Supabase `sa-east-1`: `supabase link`, `db push`, habilitar o hook *Before User Created*; Vercel com envs e domínio `meufisio.com.br`; URLs de redirecionamento de auth). O deploy é feito pelo autor.
- [ ] **Step 4: Commit** `docs: README, e2e do fluxo principal`

---

## Fase 2 — Conteúdo clínico

Cada task desta fase escreve conteúdo YAML seguindo **Content Shapes** e termina com a base validando. Nenhum código de app muda aqui (se faltar algo no schema, parar e reportar).

**Procedimento comum a todas as tasks de conteúdo (siga em cada uma):**
1. Para cada condição/diagnóstico, buscar evidência no PubMed via E-utilities (`esearch.fcgi?db=pubmed&term=…` e `esummary.fcgi`) — preferir revisões sistemáticas, diretrizes e ensaios clínicos; ler o **resumo** e só citar um PMID para a recomendação que ele sustenta. Registrar cada PMID em `conteudo/artigos.yaml` com título, ano e revista exatamente como no PubMed.
2. Escrever perguntas com `porque` didático, opções curtas para tocar com o polegar, `pesos` coerentes, red flags clínicos da região/área e `pre_resposta` para expressões comuns.
3. Escrever **pelo menos 2 `casos-exemplo` por condição** (investigar) ou **1 por diagnóstico** (avaliar), incluindo ao menos um caso com red flag por região/área.
4. Run `npm run conteudo:validar` → sem erros; `npm run conteudo:pmids` → todos os PMIDs existem e os títulos conferem; `npm test` → PASS.
5. **Commit** `content: <região/área>`. Todo item nasce não revisado (status vive no banco). A liberação ao público acontece depois da revisão da estudante, pelo painel da Task 13.

### Task 15: Biblioteca de testes clínicos e escalas
- `conteudo/testes/`: os testes usados pelas 10 regiões (≥ 60), cada um com `como_fazer`, `interpretacao` e `pesos`.
- `conteudo/escalas/`: escalas de uso livre usadas nas áreas, com `fonte_licenca` verificada — no mínimo: Berg, Ashworth modificada, Timed Up and Go, velocidade de marcha 10 m, teste de caminhada de 6 minutos, Borg (dispneia/esforço), mMRC, Escala Visual Analógica/Numérica de dor, Oxford modificada (força do assoalho pélvico), Escala de Força Muscular (MRC 0–5), Índice de Barthel. Escalas reconhecidamente protegidas (ex.: MIF/FIM, MEEM/MMSE, AIMS) entram como `licenca: protegida` sem itens. Na dúvida, `protegida`.
- Commit `content: testes clínicos e escalas`

### Task 16: Ortopedia — ombro e joelho (8–12 condições cada)
### Task 17: Ortopedia — coluna lombar e cervical (8–12 condições cada)
### Task 18: Ortopedia — cabeça/ATM e coluna torácica (8–12 condições cada; torácica pode ter menos se a literatura não sustentar)
### Task 19: Ortopedia — cotovelo e punho/mão (8–12 condições cada)
### Task 20: Ortopedia — quadril e tornozelo/pé (8–12 condições cada)
### Task 21: Avaliar — Ortopedia (6–10 diagnósticos: ex. pós-operatório de LCA, artroplastia de quadril/joelho, fratura de rádio distal, reparo do manguito, lombalgia crônica)
### Task 22: Avaliar — Neurológica (6–10: ex. AVC agudo/subagudo/crônico, Parkinson, lesão medular, esclerose múltipla, TCE)
### Task 23: Avaliar — Cardiorrespiratória (6–10: ex. DPOC, asma, pós-operatório cardíaco, insuficiência cardíaca, pneumonia/UTI, COVID longa)
### Task 24: Avaliar — Geriatria (6–10: ex. risco de quedas, sarcopenia, osteoporose, fragilidade, imobilismo)
### Task 25: Avaliar — Pediátrica (6–10: ex. paralisia cerebral, atraso do desenvolvimento motor, torcicolo congênito, bronquiolite, mielomeningocele)
### Task 26: Avaliar — Pélvica (6–10: ex. incontinência urinária de esforço, de urgência, gestação, pós-parto, dor pélvica crônica, pós-prostatectomia)
### Task 27: Glossário (~150 termos de todas as áreas, com sinônimos e siglas)

Cada uma das Tasks 16–27 segue o **procedimento comum** acima, com o commit `content: <nome>`.
