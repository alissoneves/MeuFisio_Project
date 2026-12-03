# MeuFisio

Assistente de raciocínio clínico para estudantes de fisioterapia. Dois caminhos:

- **Investigar caso** — queixa sem diagnóstico (ortopedia): mapa do corpo → perguntas → hipóteses Alta/Média/Baixa → testes → conduta com artigos do PubMed.
- **Avaliar paciente** — diagnóstico conhecido (6 áreas): roteiro de avaliação, escalas calculadas, critérios de segurança, objetivos e conduta.

Sem IA ao vivo: o raciocínio vem de uma **base de conhecimento** (YAML em `conteudo/`) e de **motores determinísticos** (`src/motor/`). Os casos ficam no aparelho (IndexedDB) e sincronizam com o Supabase quando há conexão.

Stack: Next.js 16 (App Router, PWA com Serwist), React 19, TypeScript, Supabase (Auth + Postgres com RLS), Vitest, Playwright.

---

## 1. Setup local

Pré-requisitos: Node.js 22+ e um projeto Supabase de desenvolvimento (na nuvem — **não é preciso Docker**).

```bash
npm install
cp .env.example .env.local      # preencha as chaves do projeto de desenvolvimento
npm run db:push                 # aplica supabase/migrations no banco (usa SUPABASE_DB_URL)
npm run conteudo:compilar       # gera public/conteudo/<versao>.json
npm run dev                     # http://localhost:3000
```

No painel do Supabase de desenvolvimento (Authentication → Sign In / Providers → Email), a confirmação de e-mail pode ficar **desligada** para agilizar testes.

> Nunca cole a `SUPABASE_DB_URL` (ela contém a senha do banco) em logs, issues ou conversas. Os scripts não a imprimem.

### Primeiro acesso (cadastro só por convite)

O cadastro exige convite até que um admin ligue o **cadastro público**. A regra fica no banco (trigger `before insert` em `auth.users`, migration `0003`), então não há hook para configurar no painel.

1. Crie um convite pelo terminal: `npm run convite:criar -- seu@email.com` (imprime o código).
2. Abra `/cadastrar?convite=<código>` e crie a conta.
3. Torne-se admin no **SQL Editor** do Supabase:

   ```sql
   update public.perfis set papel = 'admin'
   where id = (select id from auth.users where email = 'seu@email.com');
   ```

4. Daí em diante, gere convites pela tela **Perfil → Convites** (`/admin/convites`).

### Dar o papel de revisora à estudante

Depois que ela se cadastrar pelo convite:

```sql
update public.perfis set papel = 'revisor'
where id = (select id from auth.users where email = 'email.da@estudante.com');
```

A revisora vê **Marcar como revisado** e **Sugerir correção** em cada item de conteúdo, e o painel **Perfil → Revisão** (`/admin/revisao`) com o progresso e os testes sem vídeo. O admin libera áreas e regiões em **Perfil → Liberações** e aplica as sugestões em `/admin/sugestoes`.

---

## 2. Comandos

| Comando | O que faz |
|---|---|
| `npm run dev` | Servidor de desenvolvimento |
| `npm test` | Testes unitários e de componentes (Vitest) |
| `npm run test:db [arquivo]` | Testes pgTAP de `supabase/tests/` contra `SUPABASE_DB_URL` (cada arquivo roda em transação com rollback) |
| `E2E_SUPABASE=1 npm run test:e2e` | E2E (Playwright, build de produção) contra o Supabase do `.env.local`; cria e apaga os próprios usuários/convites |
| `npm run db:push` | Aplica as migrations no banco de `SUPABASE_DB_URL` |
| `npm run convite:criar -- [email]` | Cria um convite válido por 14 dias |
| `npm run build` | Valida e compila o conteúdo e gera o build de produção |

### Conteúdo clínico (`conteudo/`)

| Comando | O que faz |
|---|---|
| `npm run conteudo:validar` | Valida o YAML (schema, referências, casos-exemplo contra o motor) |
| `npm run conteudo:compilar` | Gera `public/conteudo/<versao>.json` e `atual.json` |
| `npm run conteudo:pmids` | Confere no PubMed se cada PMID de `conteudo/artigos.yaml` existe e se o título confere |

Regras: conduta só com artigo do PubMed listado em `artigos.yaml`; escalas com `licenca: protegida` não têm itens; todo item nasce **não revisado** (o status vive no banco, por hash do conteúdo — se o texto mudar, volta a "em revisão"). Áreas/regiões só aparecem para estudantes depois de liberadas no painel.

---

## 3. Deploy (feito pelo autor)

### Supabase de produção — região São Paulo (`sa-east-1`)

1. Crie o projeto em **South America (São Paulo)**.
2. Aplique as migrations: coloque a connection string de produção em `SUPABASE_DB_URL` (num `.env` separado, fora do repositório) e rode `npm run db:push`, **ou** use a CLI: `npx supabase link --project-ref <ref>` e `npx supabase db push`.
3. Authentication → URL Configuration:
   - **Site URL**: `https://meufisio.com.br`
   - **Redirect URLs**: `https://meufisio.com.br/auth/confirmar` (e `https://*-<sua-conta>.vercel.app/auth/confirmar` se quiser testar previews)
4. Authentication → Email: **ligue a confirmação de e-mail** em produção e revise os textos dos e-mails em português.
5. Crie o primeiro admin como na seção 1 (convite pelo script apontando para produção + SQL).

### Vercel

1. Importe o repositório. A região das funções já está em `vercel.json` (`gru1`, São Paulo).
2. Variáveis de ambiente (Production): `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (ou `..._ANON_KEY`), `SUPABASE_SERVICE_ROLE_KEY`, `NEXT_PUBLIC_SITE_URL=https://meufisio.com.br`.
3. Domínio: adicione `meufisio.com.br` em Settings → Domains e configure o DNS indicado.
4. O build (`npm run build`) valida e compila o conteúdo; um erro no YAML impede o deploy.

### Busca de vídeos no YouTube (biblioteca de exercícios)

1. No [Google Cloud Console](https://console.cloud.google.com/), crie um projeto e ative a **YouTube Data API v3** (APIs e serviços → Biblioteca).
2. Em Credenciais, crie uma **chave de API** e restrinja-a à YouTube Data API v3.
3. Coloque a chave em `YOUTUBE_API_KEY` (`.env.local` e variáveis da Vercel). Ela só é lida no servidor.
4. A cota gratuita (10.000 unidades por dia) dá cerca de 100 buscas por dia; as buscas ficam em cache por 24 h. Sem a chave, a aba Descobrir avisa e o resto do app funciona.

### Antes de abrir ao público

- Revisão dos **Termos de uso** e da **Política de privacidade** por advogado de LGPD.
- Conteúdo revisado pela estudante e liberado área por área; depois, ligar **Cadastro público** em `/admin/convites`.
