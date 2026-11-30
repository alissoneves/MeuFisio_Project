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

test.describe("avaliações", () => {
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
        await admin.from("links_publicos").delete().in("org_id", orgs);
        await admin.from("questionarios_enviados").delete().in("org_id", orgs);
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

  test("aplicar escala, enviar o questionário ao paciente, responder sem login e ver a evolução", async ({ page, browser, baseURL }) => {
    test.setTimeout(240_000);

    // 1. Cadastro por convite, consultório e um paciente com telefone.
    const codigo = gerarCodigoConvite();
    codigosCriados.push(codigo);
    const { error } = await clienteAdmin()
      .from("convites")
      .insert({ codigo, expira_em: new Date(Date.now() + 86_400_000).toISOString() });
    expect(error).toBeNull();
    const email = `avaliacoes-${Date.now()}@example.com`;
    emailsCriados.push(email);
    await page.goto(`/cadastrar?convite=${codigo}`);
    await page.getByLabel("Nome").fill("Fisio Avaliações");
    await page.getByLabel("E-mail").fill(email);
    await page.getByLabel(/^Senha/).fill("senha-segura-123");
    await page.getByRole("checkbox").check();
    await page.getByRole("button", { name: "Criar conta" }).click();
    await page.waitForURL((u) => u.pathname === "/boas-vindas");
    await page.getByLabel("Nome do consultório ou estúdio").fill("Fisio Avaliações Domiciliar");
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

    // 2. O profissional aplica a escala de dor: nota 7.
    await page.goto(`${urlFicha}?aba=avaliacoes`);
    await expect(page.getByText("Nenhuma avaliação registrada ainda.")).toBeVisible();
    await page.waitForLoadState("networkidle");
    await page.getByRole("link", { name: /^Aplicar Escala Numérica de Dor/ }).click();
    await page.waitForURL(/\/avaliar\/end_dor$/);
    await page.waitForLoadState("networkidle");
    await page.getByRole("button", { name: "7", exact: true }).click();
    await page.getByRole("button", { name: "Salvar avaliação" }).click();
    await page.waitForURL(/\?aba=avaliacoes$/);
    const tabela = page.getByRole("table", { name: /^Evolução: Escala Numérica de Dor/ });
    await expect(tabela.getByText("7/10")).toBeVisible();
    await expect(tabela.getByText("Aplicada por você")).toBeVisible();

    // 3. Gera o link do questionário e confere a mensagem do WhatsApp.
    await page.waitForLoadState("networkidle");
    await page.getByRole("button", { name: /^Gerar link/ }).click();
    const enviar = page.getByRole("link", { name: "Enviar no WhatsApp" });
    const href = (await enviar.getAttribute("href"))!;
    expect(href.startsWith("https://wa.me/5511987654321?text=")).toBe(true);
    const link = decodeURIComponent(href).match(/https?:\/\/\S+\/q\/[A-Za-z0-9_-]{43}/)![0];

    // 4. O paciente abre o link em outro navegador, sem login, e responde: nota 3.
    const contexto = await browser.newContext({ baseURL });
    const paciente = await contexto.newPage();
    await paciente.goto(link);
    await expect(paciente.getByRole("heading", { name: /Olá, Lourdes!/ })).toBeVisible();
    await expect(paciente.getByText("Pereira")).toHaveCount(0);
    await paciente.waitForLoadState("networkidle");
    await paciente.getByRole("button", { name: "3", exact: true }).click();
    await paciente.getByRole("button", { name: "Enviar respostas" }).click();
    await expect(paciente.getByText("Suas respostas foram enviadas.")).toBeVisible();

    // 5. O mesmo link não vale duas vezes.
    await paciente.goto(link);
    await expect(paciente.getByText("Link inválido ou expirado.")).toBeVisible();
    await contexto.close();

    // 6. A evolução mostra a resposta do paciente com a variação, e Hoje avisa.
    await page.goto(`${urlFicha}?aba=avaliacoes`);
    const evolucao = page.getByRole("table", { name: /^Evolução: Escala Numérica de Dor/ });
    await expect(evolucao.getByText("3/10")).toBeVisible();
    await expect(evolucao.getByText("−4")).toBeVisible();
    await expect(evolucao.getByText("Respondida pelo paciente")).toBeVisible();
    await page.goto("/");
    await expect(page.getByText(/Lourdes Pereira respondeu a .*: 3 \(antes 7\)/)).toBeVisible();
  });
});
