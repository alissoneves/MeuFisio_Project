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

test.describe("fichas e lembretes de reenvio", () => {
  test.beforeAll(async () => {
    test.skip(process.env.E2E_SUPABASE !== "1", "Defina E2E_SUPABASE=1 para rodar contra o Supabase do .env.local.");
    test.skip(!(await supabaseAlcancavel()), "Supabase do .env.local inacessível.");
  });

  test.afterAll(async () => {
    if (process.env.E2E_SUPABASE !== "1" || !(await supabaseAlcancavel())) return;
    const admin = clienteAdmin();
    const { data } = await admin.auth.admin.listUsers({ perPage: 1000 });
    const ids = (data?.users ?? []).filter((u) => u.email && emailsCriados.includes(u.email)).map((u) => u.id);
    if (ids.length > 0) {
      const { data: vinculos } = await admin.from("membros").select("org_id").in("user_id", ids);
      const orgs = (vinculos ?? []).map((v) => v.org_id as string);
      if (orgs.length > 0) {
        await admin.from("links_publicos").delete().in("org_id", orgs);
        await admin.from("reenvios_programados").delete().in("org_id", orgs);
        await admin.from("fichas_preenchidas").delete().in("org_id", orgs);
        await admin.from("modelos_ficha").delete().in("org_id", orgs);
        await admin.from("questionarios_enviados").delete().in("org_id", orgs);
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

  test("cria a ficha, preenche, vê no histórico; lembrete vence em Hoje e some ao enviar", async ({ page }) => {
    test.setTimeout(300_000);

    const codigo = gerarCodigoConvite();
    codigosCriados.push(codigo);
    const { error } = await clienteAdmin()
      .from("convites")
      .insert({ codigo, expira_em: new Date(Date.now() + 86_400_000).toISOString() });
    expect(error).toBeNull();
    const email = `fichas-${Date.now()}@example.com`;
    emailsCriados.push(email);
    await page.goto(`/cadastrar?convite=${codigo}`);
    await page.getByLabel("Nome").fill("Fisio Fichas");
    await page.getByLabel("E-mail").fill(email);
    await page.getByLabel(/^Senha/).fill("senha-segura-123");
    await page.getByRole("checkbox").check();
    await page.getByRole("button", { name: "Criar conta" }).click();
    await page.waitForURL((u) => u.pathname === "/boas-vindas");
    await page.getByLabel("Nome do consultório ou estúdio").fill("Fisio Fichas Domiciliar");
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

    // 1. Modelo de ficha: um campo número (graus) e um de nota.
    await page.goto("/mais/fichas");
    await page.waitForLoadState("networkidle");
    await expect(page.getByText(/Nenhuma ficha ainda/)).toBeVisible();
    await page.getByLabel("Nome da ficha").fill("Medidas do joelho");
    await page.getByLabel("Nome do campo 1").fill("Flexão");
    await page.getByLabel("Tipo do campo 1").selectOption("numero");
    await page.getByLabel("Unidade do campo 1").fill("graus");
    await page.getByRole("button", { name: "Adicionar campo" }).click();
    await page.getByLabel("Nome do campo 2").fill("Dor");
    await page.getByLabel("Tipo do campo 2").selectOption("nota");
    await page.getByRole("button", { name: "Salvar ficha" }).click();
    await expect(page.getByRole("strong").filter({ hasText: "Medidas do joelho" })).toBeVisible();

    // 2. Preenche para o paciente e vê no histórico.
    await page.goto(`${urlFicha}?aba=avaliacoes`);
    await page.waitForLoadState("networkidle");
    await page.getByRole("link", { name: "Preencher Medidas do joelho" }).click();
    await page.waitForLoadState("networkidle");
    await page.getByLabel("Flexão (graus)").fill("110,5");
    await page.getByLabel("Dor", { exact: true }).selectOption("4");
    await page.getByRole("button", { name: "Salvar ficha" }).click();
    await page.waitForURL(/\?aba=avaliacoes$/);
    await expect(page.getByText("Flexão: 110,5 graus")).toBeVisible();
    await expect(page.getByText("Dor: 4")).toBeVisible();

    // 3. Mudar o modelo não reescreve a ficha já preenchida (a cópia fica como estava).
    await page.goto("/mais/fichas");
    await page.waitForLoadState("networkidle");
    await page.getByText("Editar Medidas do joelho").click();
    const edicao = page.locator("details").filter({ hasText: "Editar Medidas do joelho" });
    await edicao.getByLabel("Nome da ficha").fill("Medidas do joelho (nova)");
    await edicao.getByRole("button", { name: "Salvar ficha" }).click();
    await expect(page.getByRole("strong").filter({ hasText: "Medidas do joelho (nova)" })).toBeVisible();
    await page.goto(`${urlFicha}?aba=avaliacoes`);
    await page.waitForLoadState("networkidle");
    await expect(page.getByRole("strong").filter({ hasText: /^Medidas do joelho$/ })).toBeVisible();

    // 4. Lembrete de reenvio: programa a cada 7 dias; ainda não vence, então Hoje não mostra.
    await page.getByLabel("Repetir Escala Numérica de Dor (END) / Escala Visual Analógica (EVA)").selectOption("7");
    await expect(page.getByRole("status").filter({ hasText: "Lembrete salvo." })).toBeVisible();
    await page.goto("/");
    await page.waitForLoadState("networkidle");
    await expect(page.getByText(/Reenviar .* para Lourdes/)).toHaveCount(0);

    // 5. Vence (data no passado, pelo banco): aparece em Hoje com o link para a aba.
    const { data: vinculos } = await clienteAdmin().from("organizacoes").select("id").eq("nome", "Fisio Fichas Domiciliar");
    const orgId = vinculos![0].id as string;
    const ontem = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
    const { error: erroData } = await clienteAdmin().from("reenvios_programados").update({ proximo_em: ontem }).eq("org_id", orgId);
    expect(erroData).toBeNull();
    await page.goto("/");
    await page.waitForLoadState("networkidle");
    await expect(page.getByText(/Reenviar .* para Lourdes/)).toBeVisible();

    // 6. Enviar o questionário cumpre o lembrete: some de Hoje.
    await page.getByRole("link", { name: /Reenviar .* para Lourdes/ }).click();
    await page.waitForURL(/\?aba=avaliacoes$/);
    await page.waitForLoadState("networkidle");
    await page.getByRole("button", { name: /^Gerar link/ }).click();
    await expect(page.getByRole("link", { name: "Enviar no WhatsApp" })).toBeVisible();
    await page.goto("/");
    await page.waitForLoadState("networkidle");
    await expect(page.getByText(/Reenviar .* para Lourdes/)).toHaveCount(0);
  });
});
