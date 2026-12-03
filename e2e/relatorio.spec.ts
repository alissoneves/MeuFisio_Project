import { readFile } from "node:fs/promises";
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

test.describe("relatório e exportação", () => {
  test.beforeAll(async () => {
    test.skip(process.env.E2E_SUPABASE !== "1", "Defina E2E_SUPABASE=1 para rodar contra o Supabase do .env.local.");
    test.skip(!(await supabaseAlcancavel()), "Supabase do .env.local inacessível.");
  });

  // Remove só o que o teste criou, na ordem das dependências; a auditoria vai por último.
  test.afterAll(async () => {
    if (process.env.E2E_SUPABASE !== "1" || !(await supabaseAlcancavel())) return;
    const admin = clienteAdmin();
    const { data } = await admin.auth.admin.listUsers({ perPage: 1000 });
    const ids = (data?.users ?? []).filter((u) => u.email && emailsCriados.includes(u.email)).map((u) => u.id);
    if (ids.length > 0) {
      const { data: vinculos } = await admin.from("membros").select("org_id").in("user_id", ids);
      const orgs = (vinculos ?? []).map((v) => v.org_id as string);
      if (orgs.length > 0) {
        await admin.from("avaliacoes").delete().in("org_id", orgs);
        await admin.from("mensagens_enviadas").delete().in("org_id", orgs);
        await admin.from("modelos_mensagem").delete().in("org_id", orgs);
        await admin.from("pacientes").delete().in("org_id", orgs);
        await admin.from("auditoria").delete().in("org_id", orgs);
      }
      for (const id of ids) await admin.auth.admin.deleteUser(id);
      if (orgs.length > 0) await admin.from("organizacoes").delete().in("id", orgs);
    }
    if (codigosCriados.length) await admin.from("convites").delete().in("codigo", codigosCriados);
  });

  test("gera o PDF do relatório, exporta os dados do paciente e mostra a política de privacidade nova", async ({ page }) => {
    test.setTimeout(180_000);

    // 1. Cadastro por convite, consultório e um paciente.
    const codigo = gerarCodigoConvite();
    codigosCriados.push(codigo);
    const { error } = await clienteAdmin()
      .from("convites")
      .insert({ codigo, expira_em: new Date(Date.now() + 86_400_000).toISOString() });
    expect(error).toBeNull();
    const email = `relatorio-${Date.now()}@example.com`;
    emailsCriados.push(email);
    await page.goto(`/cadastrar?convite=${codigo}`);
    await page.getByLabel("Nome").fill("Fisio Relatório");
    await page.getByLabel("E-mail").fill(email);
    await page.getByLabel(/^Senha/).fill("senha-segura-123");
    await page.getByRole("checkbox").check();
    await page.getByRole("button", { name: "Criar conta" }).click();
    await page.waitForURL((u) => u.pathname === "/boas-vindas");
    await page.getByLabel("Nome do consultório ou estúdio").fill("Fisio Relatório Domiciliar");
    await page.getByRole("button", { name: "Começar a usar" }).click();
    await page.waitForURL((u) => u.pathname === "/");

    await page.goto("/pacientes/novo");
    await page.getByLabel("Nome", { exact: true }).fill("Lourdes Pereira");
    await page.getByLabel("Telefone", { exact: true }).fill("(11) 98765-4321");
    await page.getByLabel("Logradouro").fill("R. Itapura");
    await page.getByLabel("Número").fill("412");
    await page.getByLabel("Bairro").fill("Tatuapé");
    await page.getByLabel("Cidade", { exact: true }).fill("São Paulo");
    await page.getByRole("checkbox").check();
    await page.getByRole("button", { name: "Cadastrar paciente" }).click();
    await page.waitForURL(/\/pacientes\/[0-9a-f-]{36}$/);
    const urlFicha = page.url();

    // 2. Relatório: abre o formulário pela ficha, escreve o resumo e baixa o PDF.
    await page.waitForLoadState("networkidle");
    await page.getByRole("link", { name: "Gerar relatório em PDF" }).click();
    await page.waitForURL(/\/relatorio$/);
    await page.waitForLoadState("networkidle");
    await page.getByLabel("Resumo da evolução (opcional)").fill("Evoluiu bem, com mais amplitude de movimento.");
    const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Gerar PDF" }).click()]);
    expect(download.suggestedFilename()).toMatch(/^relatorio-lourdes-pereira-\d{4}-\d{2}-\d{2}_\d{4}-\d{2}-\d{2}\.pdf$/);
    const caminho = await download.path();
    const bytes = await readFile(caminho);
    expect(bytes.subarray(0, 5).toString("latin1")).toBe("%PDF-");
    expect(bytes.length).toBeGreaterThan(1500);

    // 3. Exportar os dados do paciente.
    const exportacao = await page.request.get(`${urlFicha}/exportar`);
    expect(exportacao.status()).toBe(200);
    expect(exportacao.headers()["content-type"]).toContain("application/json");
    const json = await exportacao.json();
    expect(json.paciente.nome).toBe("Lourdes Pereira");
    expect(json.versao).toBe(1);
    expect(Array.isArray(json.evolucoes)).toBe(true);

    // 4. Relatório e exportação de paciente que não existe: 404.
    const inexistente = await page.request.get(`/pacientes/00000000-0000-4000-8000-000000000000/exportar`);
    expect(inexistente.status()).toBe(404);

    // 5. A política de privacidade nova avisa sobre ditado e IA.
    await page.goto("/privacidade");
    await expect(page.getByText(/enviados à Anthropic/)).toBeVisible();
    await expect(page.getByText(/enviado ao fornecedor do navegador/)).toBeVisible();
  });
});
