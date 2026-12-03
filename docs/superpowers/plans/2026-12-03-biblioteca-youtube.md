# Biblioteca de exercícios com busca no YouTube: plano de implementação

> **Para agentes:** SUB-SKILL OBRIGATÓRIA: use superpowers:subagent-driven-development (recomendado) ou superpowers:executing-plans para executar este plano tarefa a tarefa. Os passos usam caixas de seleção (`- [ ]`).

**Meta:** o fisioterapeuta acha vídeos de exercício do YouTube por categoria dentro do app, guarda numa biblioteca da organização e liga exercícios a um paciente para o próximo atendimento.

**Arquitetura:** reaproveita a tabela `exercicios` (ganha categoria e metadados do vídeo); nova tabela de categorias por organização e nova tabela de exercícios pendentes por paciente. A busca roda só no servidor (YouTube Data API v3) com cache de 24 h. Telas: abas em `/exercicios` e uma seção nova na aba Exercícios da ficha.

**Tecnologias:** Next.js (App Router, server actions), Supabase (migração SQL, RLS, pgTAP), Zod, Vitest, Playwright. Siga os padrões de `src/app/(app)/exercicios/acoes.ts` e `supabase/migrations/0019_exercicios.sql`.

**Spec:** `docs/superpowers/specs/2026-12-03-biblioteca-youtube-design.md` (leia inclusive a seção "Decisões tomadas depois da revisão").

## Restrições globais

- Textos de tela em português do Brasil. Tudo filtrado por `org_id` com RLS (`public.is_membro(org_id)`), como no resto do app.
- `YOUTUBE_API_KEY` só no servidor (arquivo `server-only`), nunca em código do navegador nem em log. Acrescentar a variável vazia em `.env.example` e uma linha no README.
- Cache de busca: 24 h. Cota esgotada (403 `quotaExceeded`): "Limite diário do YouTube atingido. Volta amanhã." Sem chave: aviso próprio. O resto do app segue funcionando.
- Cada vídeo tem uma só categoria. Um vídeo (`youtube_id`) aparece uma vez por organização entre os exercícios ativos.
- "Remover da biblioteca" = `ativo=false`; programas existentes continuam com o exercício; adicionar o mesmo vídeo de novo reativa a linha antiga.
- Exercícios e programas que já existem não podem quebrar nem perder dados. Regiao, objetivo e nível passam a ser opcionais no banco, mas o formulário atual continua exigindo os três.
- Cinco categorias iniciais criadas no primeiro uso da organização: Neuro, Ortopedia, Respiratório, Idoso, Pilates.
- Antes de cada commit: `npx vitest run` (PowerShell, `C:\` maiúsculo) e `npx tsc --noEmit` verdes.

## Foco da revisão

- Organização com exercícios antigos sem categoria e sem vídeo: aparecem em "Sem categoria" e nada quebra nas telas de programa (campos agora podem ser nulos).
- Dois exercícios ativos antigos com o mesmo `youtube_id`: a migração não pode falhar (desativa o mais antigo).
- Busca com termo vazio, só espaços ou com 200+ caracteres: recusada antes de gastar cota.
- Resposta da API sem `items`, com vídeo sem duração (transmissão ao vivo) ou com título cheio de entidades HTML (`&amp;`, `&#39;`): a tela mostra o que der sem quebrar.
- Paciente arquivado ou de outra organização recebendo exercício: recusado.
- Categoria com vídeos: excluir é recusado; renomear para um nome que já existe: recusado.

---

### Tarefa 1: Migração 0022 e testes de banco

**Arquivos:**
- Criar: `supabase/migrations/0022_biblioteca_exercicios.sql`
- Criar: `supabase/tests/biblioteca.test.sql` (modelo: `supabase/tests/exercicios.test.sql`)

**Interfaces:**
- Produz (tabelas/colunas, para as próximas tarefas):
  - `categorias_exercicio(id uuid, org_id, nome text 1..40, termos text 1..120, criado_em)`, único `(org_id, lower(nome))`.
  - `exercicios`: novas colunas `categoria_id uuid null references categorias_exercicio`, `canal text null (<=100)`, `duracao_seg integer null`; `regiao`, `objetivo`, `nivel` passam a aceitar nulo (as checagens existentes continuam valendo quando preenchidos); índice único parcial `(org_id, youtube_id) where ativo and youtube_id is not null`.
  - `exercicios_paciente(id uuid, org_id, paciente_id, exercicio_id, observacao text null (<=300), criado_por uuid, criado_em)`, único `(paciente_id, exercicio_id)`.
- Grants: `exercicios` — insert e update incluem `categoria_id, canal, duracao_seg`; `categorias_exercicio` — select, insert, update(nome, termos), delete; `exercicios_paciente` — select, insert, delete. RLS por `is_membro(org_id)`; insert em `exercicios_paciente` e `categorias_exercicio` confere que paciente/exercício/categoria são da mesma organização. Gatilho `public.auditar()` nas duas tabelas novas (como em `0021_anexos.sql`).

- [ ] **Passo 1: Escrever `biblioteca.test.sql` (falha antes da migração)**, com asserts: org B não enxerga categorias nem pendências da org A; insert de `exercicios_paciente` com paciente de outra organização falha; segundo insert do mesmo (paciente, exercício) falha; dois exercícios ativos com o mesmo `youtube_id` na mesma org falham, mas um inativo + um ativo passam; `exercicios` aceita linha sem regiao/objetivo/nivel; excluir categoria que tem exercício falha (`on delete restrict`).
- [ ] **Passo 2: Rodar e ver falhar** — mesmo comando usado para `supabase/tests/exercicios.test.sql` (veja o README); esperado: falha por tabela inexistente.
- [ ] **Passo 3: Escrever a migração.** Antes de criar o índice único, desative (`ativo=false`) os duplicados ativos por (org, `youtube_id`) mantendo o mais recente. Aplique no banco de dev como nas migrações anteriores.
- [ ] **Passo 4: Rodar os testes de banco** — esperado: todos passam, inclusive `exercicios.test.sql` e `rls.test.sql` antigos.
- [ ] **Passo 5: Commit** `feat(db): categorias, pendências por paciente e metadados de vídeo nos exercícios`.

### Tarefa 2: Regras puras da busca (`src/lib/youtube-busca.ts`)

**Arquivos:**
- Criar: `src/lib/youtube-busca.ts`, `tests/unit/youtube-busca.test.ts`

**Interfaces:**
- Produz:
  - `export const CATEGORIAS_INICIAIS: { nome: string; termos: string }[]` (as cinco; `termos` em português, ex.: Neuro → `"exercícios fisioterapia neurológica"`).
  - `export type VideoEncontrado = { youtubeId: string; titulo: string; canal: string; duracaoSeg: number | null; miniatura: string }`.
  - `export function duracaoISOParaSegundos(iso: string): number | null` (`PT1H2M3S`, `PT45S`, `P0D` ou lixo → `null`).
  - `export function formatarDuracao(seg: number | null): string` (`6:12`, `1:02:03`, vazio se nulo).
  - `export function decodificarEntidades(t: string): string` (`&amp; &lt; &gt; &quot; &#39;`).
  - `export function montarConsulta(termosDaCategoria: string, consultaLivre: string): string | null` (aparada; livre vazia usa só os termos; total acima de 150 caracteres → `null`).
  - `export function lerRespostaBusca(busca: unknown, detalhes: unknown): VideoEncontrado[]` (ignora itens sem `id.videoId` válido por `lerYoutube`; título decodificado; miniatura `medium`; tolera `items` ausente).

- [ ] **Passo 1: Testes** com os valores acima como asserts (inclui `duracaoISOParaSegundos("P0D") === null`, `formatarDuracao(372) === "6:12"`, `montarConsulta("a", "   ") === "a"`, `montarConsulta("a", "x".repeat(200)) === null`, resposta `{}` → `[]`, título `"A &amp; B"` → `"A & B"`).
- [ ] **Passo 2: Rodar e ver falhar.** `npx vitest run tests/unit/youtube-busca.test.ts`
- [ ] **Passo 3: Implementar** as assinaturas acima (reuse `lerYoutube` de `src/lib/exercicios.ts` para validar ids).
- [ ] **Passo 4: Rodar e ver passar; commit** `feat: regras puras da busca no YouTube`.

### Tarefa 3: Busca no servidor (`src/lib/youtube-servidor.ts`)

**Arquivos:**
- Criar: `src/lib/youtube-servidor.ts`, `tests/unit/youtube-servidor.test.ts`
- Modificar: `.env.example` (`YOUTUBE_API_KEY=`), `README.md` (como criar a chave: Google Cloud, ativar "YouTube Data API v3", criar chave de API, restringi-la à API)

**Interfaces:**
- Consome: `montarConsulta`, `lerRespostaBusca` (Tarefa 2).
- Produz: `export type ResultadoBusca = { ok: true; videos: VideoEncontrado[] } | { ok: false; motivo: "sem_chave" | "cota" | "falha" | "consulta_invalida"; mensagem: string }` e `export async function buscarVideos(termosDaCategoria: string, consultaLivre: string): Promise<ResultadoBusca>`.

- [ ] **Passo 1: Testes** com `fetch` simulado: sem `YOUTUBE_API_KEY` → `sem_chave` e nenhuma chamada; consulta inválida → `consulta_invalida` sem chamada; 403 com `error.errors[0].reason === "quotaExceeded"` → `cota` com a mensagem do spec; 500 ou rede → `falha`; sucesso faz duas chamadas (`search.list` com `type=video`, `videoEmbeddable=true`, `maxResults=12`, `relevanceLanguage=pt`; depois `videos.list` com `part=contentDetails`) e devolve os vídeos; a chave nunca aparece na mensagem devolvida.
- [ ] **Passo 2: Rodar e ver falhar.**
- [ ] **Passo 3: Implementar** `buscarVideos` com `import "server-only"`; use `fetch` com `next: { revalidate: 86400 }`; a chave vai na query string só na chamada do servidor.
- [ ] **Passo 4: Rodar e ver passar; commit** `feat: busca de vídeos no YouTube pelo servidor com cache`.

### Tarefa 4: Ações da biblioteca (`src/app/(app)/exercicios/biblioteca-acoes.ts`)

**Arquivos:**
- Criar: `src/app/(app)/exercicios/biblioteca-acoes.ts`, `tests/unit/biblioteca-acoes.test.ts` (modelo de simulação do Supabase: `tests/unit/exercicios-acoes.test.ts`)
- Modificar: `src/app/(app)/exercicios/acoes.ts` (`ExercicioDaBiblioteca` com `regiao/objetivo/nivel` anuláveis) e os pontos que usam esses campos (`src/app/(app)/exercicios/page.tsx`, telas de programa) para tolerar nulo.

**Interfaces:**
- Consome: `buscarVideos` (Tarefa 3), `CATEGORIAS_INICIAIS`, `ResultadoAcao`/`errosPorCampo` de `@/lib/pacientes`.
- Produz (todas `"use server"`, com `exigirOrganizacao()`):
  - `categoriasDaOrganizacao(): Promise<{ id: string; nome: string; termos: string; total: number }[]>` (cria as cinco iniciais se a organização não tem nenhuma; `total` conta exercícios ativos).
  - `criarCategoria(nome: string, termos: string): Promise<ResultadoAcao>`, `renomearCategoria(id: string, nome: string): Promise<ResultadoAcao>` (nome duplicado recusado), `excluirCategoria(id: string): Promise<ResultadoAcao>` (recusa se tiver exercício ativo).
  - `buscarNoYoutube(categoriaId: string, consultaLivre: string): Promise<ResultadoBusca & { naBiblioteca: Record<string, { id: string; categoriaId: string | null }> }>` (cruza `youtubeId` com exercícios ativos da organização).
  - `adicionarDoYoutube(categoriaId: string, v: VideoEncontrado): Promise<ResultadoAcao>` (se existe linha inativa com o mesmo `youtube_id`, reativa e troca a categoria; se existe ativa, só define a categoria quando estava vazia; senão insere com `nome = titulo`).
  - `definirCategoriaDoExercicio(exercicioId: string, categoriaId: string | null): Promise<ResultadoAcao>`.
  - `removerDaBiblioteca(exercicioId: string): Promise<ResultadoAcao>` (`ativo=false` e apaga as pendências desse exercício).
  - `listarBiblioteca(categoriaId: string | "sem" | null): Promise<(ExercicioDaBiblioteca & { categoria_id: string | null; canal: string | null; duracao_seg: number | null })[]>`.
  - `pendentesDoPaciente(pacienteId: string): Promise<{ id: string; exercicioId: string; nome: string; youtube_id: string | null; observacao: string | null; criado_em: string }[]>`.
  - `adicionarAoPaciente(pacienteId: string, exercicioId: string, observacao: string): Promise<ResultadoAcao>` (paciente arquivado ou de outra organização recusado; repetido devolve erro amigável) e `removerDoPaciente(id: string): Promise<ResultadoAcao>`.

- [ ] **Passo 1: Testes** (simulando o Supabase): cria as cinco categorias só quando não há nenhuma; `adicionarDoYoutube` cobre os três casos (novo, ativo existente sem categoria, inativo existente reativado); `removerDaBiblioteca` marca inativo e apaga pendências sem tocar em programas; `excluirCategoria` com exercícios é recusado; `renomearCategoria` duplicada recusada; `adicionarAoPaciente` com paciente arquivado recusado e com repetição devolve a mensagem "Este exercício já está na lista do paciente."
- [ ] **Passo 2: Rodar e ver falhar.**
- [ ] **Passo 3: Implementar** as ações acima e ajustar tipos/telas para campos nulos.
- [ ] **Passo 4: Rodar a suíte inteira, `tsc`; commit** `feat: ações da biblioteca de exercícios e da lista do paciente`.

### Tarefa 5: Telas da biblioteca em `/exercicios`

**Arquivos:**
- Modificar: `src/app/(app)/exercicios/page.tsx` (abas por `?aba=biblioteca|descobrir&cat=<id|sem>`; padrão `biblioteca`)
- Criar: `src/app/(app)/exercicios/AbasBiblioteca.tsx` (servidor: abas e botões de categoria com contagem, mais "Sem categoria" quando houver), `src/app/(app)/exercicios/Descobrir.tsx` (cliente: campo de busca, chama `buscarNoYoutube`, cartões com miniatura, título, canal, duração e botão "+ Biblioteca" / "Na biblioteca" / "Definir categoria"; mostra a `mensagem` de erro em `role="alert"`), `src/app/(app)/exercicios/CartaoBiblioteca.tsx` (cliente: vídeo, botão "Adicionar a paciente", "Remover da biblioteca" com `confirm`), `src/app/(app)/exercicios/AdicionarAPaciente.tsx` (cliente: busca de paciente com `buscarPacientes`, observação opcional, chama `adicionarAoPaciente`), `src/app/(app)/exercicios/GerirCategorias.tsx` (criar, renomear, excluir).
- Testar: `tests/unit/biblioteca-telas.test.tsx` (modelo: `tests/unit/exercicios-telas.test.tsx`)

**Interfaces:**
- Consome: ações da Tarefa 4; `VideoYoutube`/player sem cookies já usado em `/p/[token]` (use o mesmo componente de player do projeto para a miniatura clicável, ou só a miniatura da API com link para o vídeo).

- [ ] **Passo 1: Testes de tela**: Descobrir mostra "Na biblioteca" para vídeo já guardado e "+ Biblioteca" para os demais; clicar em "+ Biblioteca" chama `adicionarDoYoutube` com a categoria ativa; erro de cota aparece em `role="alert"` com o texto do spec; biblioteca filtra por categoria; "Adicionar a paciente" abre a busca de paciente e, ao escolher, chama `adicionarAoPaciente` e mostra "Adicionado." em `role="status"`.
- [ ] **Passo 2: Rodar e ver falhar.**
- [ ] **Passo 3: Implementar** as telas; no máximo três toques de "Adicionar a paciente" até concluir; sem tentar traduzir o que o spec já fixa. Mantenha o link "Novo exercício" (cadastro por formulário) na biblioteca.
- [ ] **Passo 4: Rodar suíte e `tsc`; commit** `feat: telas Descobrir e Minha biblioteca`.

### Tarefa 6: Lista "Para o próximo atendimento" na ficha

**Arquivos:**
- Modificar: `src/app/(app)/pacientes/[id]/page.tsx` (função `Exercicios` carrega `pendentesDoPaciente` e passa para a aba)
- Criar: `src/app/(app)/pacientes/[id]/ListaProximoAtendimento.tsx` (cliente), `tests/unit/lista-proximo-atendimento.test.tsx`
- Modificar: `src/app/(app)/pacientes/[id]/AbaExercicios.tsx` (renderiza a lista acima dos programas)

**Interfaces:**
- Consome: `pendentesDoPaciente`, `removerDoPaciente`, `listarBiblioteca`, `adicionarAoPaciente` (Tarefa 4).

- [ ] **Passo 1: Testes**: lista vazia mostra "Nenhum exercício para o próximo atendimento." e o botão "+ Adicionar da biblioteca"; com itens mostra nome, observação e "Remover" (chama `removerDoPaciente`); escolher um exercício da biblioteca chama `adicionarAoPaciente(pacienteId, id, "")`.
- [ ] **Passo 2: Rodar e ver falhar.**
- [ ] **Passo 3: Implementar** (a seleção da biblioteca reutiliza a lista agrupada por categoria).
- [ ] **Passo 4: Rodar suíte e `tsc`; commit** `feat: lista de exercícios para o próximo atendimento na ficha`.

### Tarefa 7: Privacidade, exportação e E2E

**Arquivos:**
- Modificar: `src/app/privacidade/page.tsx` (nova linha em "Com quem os dados passam": busca de vídeos no YouTube/Google, só envia o termo digitado e o da categoria, nunca dados de paciente), `tests/unit/paginas-legais.test.tsx` (assert do novo texto), `src/app/(app)/pacientes/[id]/exportar/dados.ts` (incluir `exercicios_paciente` com `selecao: "*, exercicios(nome, youtube_id)"`), `tests/unit/exportar-paciente.test.ts` (acrescentar a tabela à lista)
- Criar: `e2e/biblioteca.spec.ts` (modelo: `e2e/exercicios.spec.ts`)

- [ ] **Passo 1: Testes unitários novos (falham)** de privacidade e exportação.
- [ ] **Passo 2: Implementar as duas mudanças e rodar a suíte.**
- [ ] **Passo 3: E2E com a rede do YouTube simulada** (`page.route` em `**/youtube/v3/**` não alcança o servidor: faça `buscarVideos` ler `process.env.YOUTUBE_API_BASE` (padrão `https://www.googleapis.com/youtube/v3`) e suba um servidor falso na porta do teste). Fluxo: abrir Descobrir, escolher Neuro, "+ Biblioteca", ir a Minha biblioteca, "Adicionar a paciente", abrir a ficha e ver o exercício em "Para o próximo atendimento", remover.
- [ ] **Passo 4: Rodar E2E** (`npm run build`, subir `npx next start -p 3100`, `E2E_SUPABASE=1 E2E_PORTA=3100 npx playwright test e2e/biblioteca.spec.ts`); esperado: verde. Commit `feat: privacidade, exportação e E2E da biblioteca de exercícios`.

---

## Revisão do plano contra o spec

Cobertura: três telas (Tarefas 5 e 6), busca e cota (2 e 3), categorias, duplicatas, reativação e remoção (1 e 4), privacidade e exportação (7). Fora do escopo respeitado (sem envio ao paciente, séries ou agenda). Assinaturas conferidas entre tarefas (`VideoEncontrado`, `ResultadoBusca`, `adicionarAoPaciente`).
