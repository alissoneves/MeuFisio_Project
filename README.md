# MeuFisio

App de gestão do dia a dia do fisioterapeuta, pensado para o celular. Atende três jeitos de trabalhar: **fisioterapia domiciliar** (prioridade), **clínica** e **Pilates**.

- **Hoje** — o próximo atendimento, o dia como trajeto e as pendências (evoluções para assinar, lembretes, respostas de questionários, valores em atraso, lembretes de reenvio).
- **Agenda e WhatsApp** — dia, semana e mês; recorrência; conflito de horário; link público para o paciente confirmar ou pedir remarcação; mensagens prontas e editáveis (o app abre o WhatsApp, nada é enviado sozinho).
- **Pacientes** — cadastro, ficha com abas (resumo, agenda, prontuário, avaliações, exercícios, financeiro), exportação de todos os dados e relatório em PDF.
- **Prontuário** — evolução SOAP com ditado por voz e organização opcional por IA, assinatura que torna a evolução imutável (correção só por adendo), anexos (fotos e PDFs), resumo do histórico e sugestão de plano pela IA.
- **Turmas do Pilates** — turmas, aulas do mês, capacidade e reposição.
- **Financeiro** — a receber, pagamentos, despesas, pacotes de sessões, cobrança pelo WhatsApp, caixa e exportação em CSV.
- **Avaliações** — escalas de licença livre aplicadas no app, questionário (END) respondido pelo paciente por link, evolução por escala, **fichas de avaliação próprias** (o profissional monta os modelos) e **lembretes de reenvio** do questionário.
- **Exercícios** — biblioteca por categoria com **busca de vídeos no YouTube**, lista "para o próximo atendimento" por paciente e programas de exercícios que o paciente acompanha por link.

Cada consultório é uma organização isolada por RLS no banco. Dados de saúde são dados sensíveis (LGPD): veja a seção 5.

Stack: Next.js 16 (App Router, PWA com Serwist), React 19, TypeScript, Supabase (Auth + Postgres com RLS), Vitest, Playwright. IA opcional pela API da Anthropic (Claude).

> O código do assistente de diagnóstico da v1 (Investigar caso, Avaliar paciente, `conteudo/`, `src/motor/`) continua no repositório, mas essas rotas não são mais servidas (veja `ROTAS_DESATIVADAS` em `src/lib/acesso.ts`). O que a v2 usa de `conteudo/` são as escalas de `conteudo/escalas/`.

Documentos de projeto (specs, planos e decisões) ficam em `docs/superpowers/`.

---

## 1. Setup local

Pré-requisitos: Node.js 22+ e um projeto Supabase de desenvolvimento (na nuvem — **não é preciso Docker**).

```bash
npm install
cp .env.example .env.local      # preencha as chaves do projeto de desenvolvimento
npm run db:push                 # aplica supabase/migrations no banco (usa SUPABASE_DB_URL)
npm run conteudo:compilar       # gera public/conteudo/<versao>.json (escalas)
npm run dev                     # http://localhost:3000
```

No painel do Supabase de desenvolvimento (Authentication → Sign In / Providers → Email), a confirmação de e-mail pode ficar **desligada** para agilizar testes.

> Nunca cole a `SUPABASE_DB_URL` (ela contém a senha do banco) nem as chaves em logs, issues ou conversas. Os scripts não as imprimem.

> O banco de desenvolvimento gratuito do Supabase **pausa após cerca de 7 dias sem uso** (erro `ENOTFOUND`). Reative no painel e, no Windows, rode `ipconfig /flushdns`.

### Testar no celular (mesma rede Wi-Fi)

```bash
npm run build
npx next start -H 0.0.0.0 -p 3000     # abra http://<IP-do-PC>:3000 no celular
```

Pode ser preciso liberar a porta 3000 no firewall do Windows. Em HTTP (sem HTTPS) o app não instala como PWA e o navegador pode negar o microfone do ditado.

### Primeiro acesso (cadastro só por convite)

O cadastro exige convite até que um admin ligue o **cadastro público**. A regra fica no banco (trigger `before insert` em `auth.users`), então não há hook para configurar no painel.

1. Crie um convite pelo terminal: `npm run convite:criar -- seu@email.com` (imprime o código).
2. Abra `/cadastrar?convite=<código>`, crie a conta, aceite os termos e crie o consultório (onboarding).
3. Para ser admin, no **SQL Editor** do Supabase:

   ```sql
   update public.perfis set papel = 'admin'
   where id = (select id from auth.users where email = 'seu@email.com');
   ```

4. Daí em diante, gere convites em **Mais → Convites** (`/admin/convites`).

---

## 2. Variáveis de ambiente

Copie `.env.example` para `.env.local`.

| Variável | Para quê | Obrigatória |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | URL do projeto Supabase | sim |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (ou `NEXT_PUBLIC_SUPABASE_ANON_KEY`) | chave pública | sim |
| `SUPABASE_SERVICE_ROLE_KEY` | chave de serviço, **só no servidor** (convites, gravações que passam pelo servidor, scripts) | sim |
| `NEXT_PUBLIC_SITE_URL` | URL pública (links de convite e e-mails de autenticação) | sim em produção |
| `SUPABASE_DB_URL` | conexão Postgres, só para `db:push` e `test:db` | só em desenvolvimento |
| `ANTHROPIC_API_KEY` | IA opcional (organizar o ditado, resumir histórico, sugerir plano). Sem ela o app funciona e o prontuário é preenchido à mão | não |
| `YOUTUBE_API_KEY` | busca de vídeos na biblioteca de exercícios (seção 4). Sem ela a aba Descobrir só avisa | não |
| `NCBI_API_KEY` | acelera `npm run conteudo:pmids` | não |
| `E2E_SUPABASE` | `1` para rodar os testes E2E contra o Supabase do `.env.local` | só nos testes |
| `YOUTUBE_API_BASE` | endereço alternativo da API do YouTube; **só para o E2E** (YouTube falso) | só nos testes |

A IA tem cota mensal por consultório (`config_app.ia_limite_mensal`, padrão 100 chamadas), reservada no banco antes de cada chamada.

---

## 3. Comandos

| Comando | O que faz |
|---|---|
| `npm run dev` | Servidor de desenvolvimento |
| `npm test` | Testes unitários e de componentes (Vitest) |
| `npm run test:db [arquivo]` | Testes pgTAP de `supabase/tests/` contra `SUPABASE_DB_URL` (cada arquivo roda em transação com rollback) |
| `E2E_SUPABASE=1 npm run test:e2e` | E2E (Playwright, build de produção) contra o Supabase do `.env.local`; cria e apaga os próprios usuários e convites |
| `npm run db:push` | Aplica as migrations no banco de `SUPABASE_DB_URL` |
| `npm run convite:criar -- [email]` | Cria um convite válido por 14 dias |
| `npm run build` | Valida e compila o conteúdo e gera o build de produção |
| `npm run lint` | ESLint |

Notas sobre os testes:

- **E2E em outra porta:** `E2E_PORTA=3101` (útil se a 3000 já está em uso). O E2E sobe o app com `next start`, então rode `npm run build` antes se o código mudou.
- **E2E da biblioteca de exercícios** (`e2e/biblioteca.spec.ts`): precisa de o app ter sido iniciado com `YOUTUBE_API_KEY=teste` e `YOUTUBE_API_BASE=http://localhost:3199`; o teste sobe um YouTube falso nessa porta. Sem isso, o teste é pulado.
- **Vitest no Windows:** rode pelo PowerShell com `C:\` maiúsculo; no Git Bash o caminho quebra.

### Conteúdo (`conteudo/`)

| Comando | O que faz |
|---|---|
| `npm run conteudo:validar` | Valida o YAML (schema, referências, casos-exemplo contra o motor) |
| `npm run conteudo:compilar` | Gera `public/conteudo/<versao>.json` e `atual.json` |
| `npm run conteudo:pmids` | Confere no PubMed se cada PMID de `conteudo/artigos.yaml` existe e se o título confere |

Só entram no app escalas com `licenca: livre` e licença verificada (campo `fonte_licenca`). Escalas protegidas não têm itens. Antes de incluir uma escala nova, confirme a licença para **uso comercial** (por exemplo, a PSFS ficou de fora por isso).

---

## 4. Busca de vídeos no YouTube (biblioteca de exercícios)

1. No [Google Cloud Console](https://console.cloud.google.com/), crie um projeto e ative a **YouTube Data API v3** (APIs e serviços → Biblioteca).
2. Em Credenciais, crie uma **chave de API** e restrinja-a à YouTube Data API v3.
3. Coloque a chave em `YOUTUBE_API_KEY` (`.env.local` e variáveis da Vercel). Ela só é lida no servidor e nunca vai ao navegador.
4. A cota gratuita (10.000 unidades por dia) dá cerca de 100 buscas por dia, somando todos os usuários da chave; as buscas ficam em cache por 24 h. Quando a cota acaba, a tela avisa "Limite diário do YouTube atingido. Volta amanhã."

---

## 5. Privacidade e LGPD (resumo para quem opera)

- O profissional é o controlador dos dados dos pacientes; o MeuFisio é operador. As páginas `/privacidade` e `/termos` descrevem o que é coletado e quem participa do tratamento: Supabase (banco e arquivos), Vercel (hospedagem), Anthropic (IA opcional), reconhecimento de voz do navegador (ditado), WhatsApp (Meta), Google Maps (rota), YouTube/Google (vídeos e busca).
- Evolução assinada, ficha preenchida e anexo não são alterados nem apagados; correções por adendo.
- A IA recebe só texto clínico (queixa, diagnóstico, evoluções assinadas e escores de avaliações), nunca nome, CPF, telefone, endereço nem anexos.
- Links públicos (`/c/`, `/q/`, `/p/`) usam token aleatório; o banco guarda só o hash.
- **Antes de abrir ao público:** revisão dos textos legais por advogado de LGPD, indicação do encarregado de dados e canal de exclusão de conta (a página de privacidade ainda não os traz).

---

## 6. Deploy (feito pelo autor)

### Supabase de produção — região São Paulo (`sa-east-1`)

1. Crie o projeto em **South America (São Paulo)**. (O banco de desenvolvimento em outra região deixa o app mais lento, porque cada tela faz várias consultas; em São Paulo isso some.)
2. Aplique as migrations: coloque a connection string de produção em `SUPABASE_DB_URL` (num `.env` separado, fora do repositório) e rode `npm run db:push`, **ou** use a CLI: `npx supabase link --project-ref <ref>` e `npx supabase db push`.
3. Authentication → URL Configuration:
   - **Site URL**: `https://meufisio.com.br`
   - **Redirect URLs**: `https://meufisio.com.br/auth/confirmar` (e `https://*-<sua-conta>.vercel.app/auth/confirmar` se quiser testar previews)
4. Authentication → Email: **ligue a confirmação de e-mail** em produção e revise os textos dos e-mails em português.
5. Crie o primeiro admin como na seção 1 (convite pelo script apontando para produção + SQL).
6. Os anexos do prontuário usam o bucket privado `prontuario`, criado pela migration `0021`.

### Vercel

1. Importe o repositório. A região das funções já está em `vercel.json` (`gru1`, São Paulo).
2. Variáveis de ambiente (Production): `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (ou `..._ANON_KEY`), `SUPABASE_SERVICE_ROLE_KEY`, `NEXT_PUBLIC_SITE_URL=https://meufisio.com.br`, e, para as funções opcionais, **`ANTHROPIC_API_KEY`** (IA) e **`YOUTUBE_API_KEY`** (busca de vídeos). Sem essas duas, a IA e a busca avisam que não estão configuradas.
3. Domínio: adicione `meufisio.com.br` em Settings → Domains e configure o DNS indicado.
4. O build (`npm run build`) valida e compila o conteúdo; um erro no YAML impede o deploy.

### Antes de abrir ao público

- Revisão dos **Termos de uso** e da **Política de privacidade** por advogado de LGPD (seção 5).
- Preencher, na política de privacidade, a região do banco e o contato do encarregado.
- Depois, ligar **Cadastro público** em `/admin/convites`.
