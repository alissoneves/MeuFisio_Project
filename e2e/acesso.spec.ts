import { expect, test } from "@playwright/test";
import { config } from "dotenv";
import { createClient } from "@supabase/supabase-js";
import { gerarCodigoConvite } from "../src/lib/acesso";

config({ path: ".env.local", quiet: true });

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

test.describe("acesso por convite", () => {
  test.beforeAll(async () => {
    test.skip(process.env.E2E_SUPABASE !== "1", "Defina E2E_SUPABASE=1 para rodar contra o Supabase do .env.local.");
    test.skip(!(await supabaseAlcancavel()), "Supabase do .env.local inacessível.");
  });

  // Remove usuários e convites criados pelo teste (service role).
  test.afterAll(async () => {
    if (process.env.E2E_SUPABASE !== "1" || !(await supabaseAlcancavel())) return;
    const admin = clienteAdmin();
    const { data } = await admin.auth.admin.listUsers({ perPage: 1000 });
    for (const u of data?.users ?? []) {
      if (u.email && emailsCriados.includes(u.email)) await admin.auth.admin.deleteUser(u.id);
    }
    if (codigosCriados.length) await admin.from("convites").delete().in("codigo", codigosCriados);
  });

  test("sem convite, o cadastro mostra a mensagem de convite", async ({ page }) => {
    const email = `sem-convite-${Date.now()}@example.com`;
    emailsCriados.push(email);
    await page.goto("/cadastrar");
    await page.getByLabel("Nome").fill("Aluna Teste");
    await page.getByLabel("E-mail").fill(email);
    await page.getByLabel(/^Senha/).fill("senha-segura-123");
    await page.getByLabel("Código de convite").fill("INVALIDO");
    await page.getByRole("checkbox").check();
    await page.getByRole("button", { name: "Criar conta" }).click();
    await expect(page.locator("main p[role=alert]")).toContainText("Cadastro apenas por convite");
  });

  test("com link de convite, cadastra, aceita os termos e cai no onboarding", async ({ page }) => {
    const codigo = gerarCodigoConvite();
    codigosCriados.push(codigo);
    const { error } = await clienteAdmin()
      .from("convites")
      .insert({ codigo, expira_em: new Date(Date.now() + 86_400_000).toISOString() });
    expect(error).toBeNull();

    const email = `aluna-${Date.now()}@example.com`;
    emailsCriados.push(email);
    await page.goto(`/cadastrar?convite=${codigo}`);
    await page.getByLabel("Nome").fill("Aluna Teste");
    await page.getByLabel("E-mail").fill(email);
    await page.getByLabel(/^Senha/).fill("senha-segura-123");
    await page.getByRole("checkbox").check();
    await page.getByRole("button", { name: "Criar conta" }).click();
    await page.waitForURL((u) => u.pathname === "/boas-vindas");
    expect(new URL(page.url()).pathname).toBe("/boas-vindas");
  });
});
