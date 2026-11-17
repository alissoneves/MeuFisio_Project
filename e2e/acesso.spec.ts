import { expect, test } from "@playwright/test";
import { config } from "dotenv";
import { createClient } from "@supabase/supabase-js";

config({ path: ".env.local", quiet: true });

async function supabaseAlcancavel(): Promise<boolean> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const chave = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !chave) return false;
  try {
    const { error } = await createClient(url, chave, { auth: { persistSession: false } })
      .from("config_app")
      .select("chave")
      .limit(1);
    return !error;
  } catch {
    return false;
  }
}

test.describe("acesso por convite", () => {
  test.beforeAll(async () => {
    test.skip(process.env.E2E_SUPABASE !== "1", "Defina E2E_SUPABASE=1 para rodar contra o Supabase do .env.local.");
    test.skip(!(await supabaseAlcancavel()), "Supabase do .env.local inacessível.");
  });

  test("sem convite, o cadastro mostra a mensagem de convite", async ({ page }) => {
    await page.goto("/cadastrar");
    await page.getByLabel("Nome").fill("Aluna Teste");
    await page.getByLabel("E-mail").fill(`sem-convite-${Date.now()}@example.com`);
    await page.getByLabel(/^Senha/).fill("senha-segura-123");
    await page.getByLabel("Código de convite").fill("INVALIDO");
    await page.getByRole("checkbox").check();
    await page.getByRole("button", { name: "Criar conta" }).click();
    await expect(page.getByRole("alert")).toContainText("Cadastro apenas por convite");
  });

  test("com link de convite, cadastra e entra (confirmação de e-mail desligada em dev)", async ({ page }) => {
    const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
      auth: { persistSession: false },
    });
    const codigo = `E${Date.now().toString(36).toUpperCase()}`.slice(0, 8).padEnd(8, "X");
    const { error } = await admin
      .from("convites")
      .insert({ codigo, expira_em: new Date(Date.now() + 86_400_000).toISOString() });
    expect(error).toBeNull();

    await page.goto(`/cadastrar?convite=${codigo}`);
    await page.getByLabel("Nome").fill("Aluna Teste");
    await page.getByLabel("E-mail").fill(`aluna-${Date.now()}@example.com`);
    await page.getByLabel(/^Senha/).fill("senha-segura-123");
    await page.getByRole("checkbox").check();
    await page.getByRole("button", { name: "Criar conta" }).click();
    await page.waitForURL((u) => u.pathname === "/" || (u.pathname === "/termos" && u.search === "?aceitar=1"));
  });
});
