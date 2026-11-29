import { expect, test, type Page } from "@playwright/test";
import { config } from "dotenv";
import { createClient } from "@supabase/supabase-js";
import { compilarBase } from "../src/conteudo/compilar";
import { gerarCodigoConvite } from "../src/lib/acesso";

/*
 * Fluxo principal contra o Supabase do .env.local (E2E_SUPABASE=1).
 * O conteúdo é a base de teste (tests/fixtures/conteudo), servida interceptando
 * /conteudo/*.json — por isso o service worker fica bloqueado neste arquivo.
 * Tudo o que o teste cria (usuários, convites, liberações) é desfeito no fim.
 */

config({ path: ".env.local", quiet: true });

const pacote = compilarBase("tests/fixtures/conteudo");
const SENHA = "senha-segura-123";
const LIBERAR = ["regiao:ombro", "area:neurologica"];

function clienteAdmin() {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false },
  });
}

async function supabaseAlcancavel(): Promise<boolean> {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) return false;
  try {
    const { error } = await clienteAdmin().from("config_app").select("chave").limit(1);
    return !error;
  } catch {
    return false;
  }
}

const emailsCriados: string[] = [];
const codigosCriados: string[] = [];
let liberacoesAntes: { item: string; liberado: boolean }[] = [];

async function servirConteudo(page: Page) {
  await page.route("**/conteudo/atual.json", (r) => r.fulfill({ json: { versao: pacote.versao } }));
  await page.route(`**/conteudo/${pacote.versao}.json`, (r) => r.fulfill({ json: pacote }));
}

async function entrar(page: Page, email: string) {
  await page.goto("/entrar");
  await page.getByLabel("E-mail").fill(email);
  await page.getByLabel("Senha").fill(SENHA);
  await page.getByRole("button", { name: "Entrar" }).click();
  await page.waitForURL((u) => u.pathname === "/");
}

test.describe("fluxo principal", () => {
  test.use({ serviceWorkers: "block" });
  test.describe.configure({ mode: "serial" });

  test.beforeAll(async () => {
    test.skip(process.env.E2E_SUPABASE !== "1", "Defina E2E_SUPABASE=1 para rodar contra o Supabase do .env.local.");
    test.skip(!(await supabaseAlcancavel()), "Supabase do .env.local inacessível.");
    const admin = clienteAdmin();
    const { data } = await admin.from("liberacoes").select("item, liberado").in("item", LIBERAR);
    liberacoesAntes = data ?? [];
    await admin.from("liberacoes").upsert(LIBERAR.map((item) => ({ item, liberado: true })));
  });

  test.afterAll(async () => {
    if (process.env.E2E_SUPABASE !== "1" || !(await supabaseAlcancavel())) return;
    const admin = clienteAdmin();
    const { data } = await admin.auth.admin.listUsers({ perPage: 1000 });
    for (const u of data?.users ?? []) {
      if (u.email && emailsCriados.includes(u.email)) await admin.auth.admin.deleteUser(u.id); // casos: cascade
    }
    if (codigosCriados.length) await admin.from("convites").delete().in("codigo", codigosCriados);
    const existiam = new Set(liberacoesAntes.map((l) => l.item));
    await admin.from("liberacoes").delete().in("item", LIBERAR.filter((i) => !existiam.has(i)));
    if (liberacoesAntes.length) await admin.from("liberacoes").upsert(liberacoesAntes);
  });

  test("convite → cadastro → investigar (com queda de rede) → Meus casos → parecido → avaliar", async ({
    browser,
  }) => {
    test.setTimeout(240_000);
    const admin = clienteAdmin();
    const sufixo = Date.now();

    // Admin: criado pela chave de serviço (precisa de convite com o e-mail, como todo cadastro).
    const emailAdmin = `admin-e2e-${sufixo}@example.com`;
    emailsCriados.push(emailAdmin);
    const codigoAdmin = gerarCodigoConvite();
    codigosCriados.push(codigoAdmin);
    await admin.from("convites").insert({ codigo: codigoAdmin, email: emailAdmin, expira_em: new Date(sufixo + 86_400_000).toISOString() });
    const { data: criado, error: erroAdmin } = await admin.auth.admin.createUser({
      email: emailAdmin,
      password: SENHA,
      email_confirm: true,
      user_metadata: { convite: codigoAdmin },
    });
    expect(erroAdmin).toBeNull();
    await admin
      .from("perfis")
      .update({ papel: "admin", termos_aceitos_em: new Date().toISOString() })
      .eq("id", criado.user!.id);

    // 1. Admin gera o convite pela tela.
    const ctxAdmin = await browser.newContext({ serviceWorkers: "block" });
    const pAdmin = await ctxAdmin.newPage();
    await servirConteudo(pAdmin);
    await entrar(pAdmin, emailAdmin);
    await pAdmin.goto("/admin/convites");
    await pAdmin.getByRole("button", { name: "Gerar convite" }).click();
    const aviso = pAdmin.getByText(/Link do convite:/);
    await expect(aviso).toBeVisible();
    const link = (await aviso.textContent())!.replace(/^.*Link do convite:\s*/, "").trim();
    const codigo = new URL(link).searchParams.get("convite")!;
    codigosCriados.push(codigo);
    await ctxAdmin.close();

    // 2. Estudante cadastra pelo link (projeto de dev com confirmação de e-mail desligada — R15).
    const ctx = await browser.newContext({ serviceWorkers: "block" });
    const page = await ctx.newPage();
    await servirConteudo(page);
    const email = `aluna-fluxo-${sufixo}@example.com`;
    emailsCriados.push(email);
    await page.goto(`/cadastrar?convite=${codigo}`);
    await page.getByLabel("Nome").fill("Aluna Fluxo");
    await page.getByLabel("E-mail").fill(email);
    await page.getByLabel(/^Senha/).fill(SENHA);
    await page.getByRole("checkbox").check();
    await page.getByRole("button", { name: "Criar conta" }).click();
    await page.waitForURL((u) => u.pathname === "/");

    // 3. Página inicial → investigar.
    await expect(page.getByText("Qual é o caso de hoje?")).toBeVisible();
    const busca = page.getByRole("searchbox", { name: "Queixa ou diagnóstico" });
    await expect(page.getByRole("button", { name: "Buscar" })).toBeEnabled();
    await busca.fill("dor no ombro direito");
    await busca.press("Enter");
    await page.waitForURL(/\/investigar\/caso\?id=[0-9a-f-]{36}$/);
    const casoId = new URL(page.url()).searchParams.get("id")!;

    await page.getByRole("button", { name: "Feminino" }).click();
    await page.getByLabel("Idade", { exact: true }).fill("30");
    await page.getByRole("button", { name: "Continuar" }).click();
    await page.getByRole("button", { name: "Na frente" }).click();
    await expect(page.getByText("A dor piora à noite?")).toBeVisible();

    // Modo avião durante uma resposta: grava no aparelho e sincroniza ao voltar.
    await ctx.setOffline(true);
    await page.getByRole("button", { name: "Não", exact: true }).click();
    await expect(page.getByText("A dor desce pelo braço?")).toBeVisible();
    await ctx.setOffline(false);
    await expect
      .poll(
        async () => {
          const { data } = await admin.from("casos").select("estado").eq("id", casoId).maybeSingle();
          return (data?.estado as { respostas?: Record<string, string> } | undefined)?.respostas?.dor_noturna ?? null;
        },
        { timeout: 30_000 },
      )
      .toBe("nao");

    await page.getByRole("button", { name: "Não", exact: true }).click();
    const speed = page.getByRole("region", { name: "Teste de Speed" });
    await speed.getByRole("button", { name: "Positivo" }).click();
    await page.getByRole("button", { name: "Ver resultado agora" }).click();
    await expect(page.getByText("Encaminhar / discutir com o preceptor")).toHaveCount(0);
    await expect(page.getByRole("link", { name: /Eccentric exercise for biceps tendinopathy/ })).toHaveAttribute(
      "href",
      "https://pubmed.ncbi.nlm.nih.gov/11111111/",
    );
    await page.getByRole("button", { name: "Salvar" }).click();
    await expect(page.getByText("Salvo em Meus casos.")).toBeVisible({ timeout: 20_000 });

    // 4. Meus casos.
    await page.goto("/casos");
    await expect(page.getByRole("link", { name: /Tendinopatia da cabeça longa do bíceps/ })).toBeVisible();

    // 5. Nova busca parecida.
    await page.goto("/");
    await expect(page.getByRole("button", { name: "Buscar" })).toBeEnabled();
    await page.getByRole("searchbox", { name: "Queixa ou diagnóstico" }).fill("dor no ombro direito");
    await expect(page.getByText(/Você teve um caso parecido/)).toBeVisible({ timeout: 15_000 });

    // 6. Avaliação: AVC → escala → interpretação → concluir.
    const busca2 = page.getByRole("searchbox", { name: "Queixa ou diagnóstico" });
    await busca2.fill("AVC");
    await busca2.press("Enter");
    await page.waitForURL(/\/avaliar\/caso\?id=[0-9a-f-]{36}$/);
    await page.getByRole("button", { name: "Pular" }).click();
    await expect(page.getByRole("note", { name: "Segurança" })).toContainText("PA > 180/110 mmHg");
    await page.getByRole("button", { name: /Equilíbrio/ }).click();
    await page.getByRole("button", { name: "4: Independente" }).click();
    await page.getByRole("button", { name: "4: Seguro" }).click();
    await expect(page.getByRole("status", { name: "Total da escala" })).toContainText("Baixo risco de queda");
    await page.getByRole("button", { name: "Concluir avaliação" }).click();
    await expect(page.getByText("Marcha com supervisão")).toBeVisible();
    await expect(page.getByRole("link", { name: /Gait training after stroke/ })).toBeVisible();

    await ctx.close();
  });
});
