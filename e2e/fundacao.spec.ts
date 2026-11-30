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

test.describe("fundação: consultório e pacientes", () => {
  test.beforeAll(async () => {
    test.skip(process.env.E2E_SUPABASE !== "1", "Defina E2E_SUPABASE=1 para rodar contra o Supabase do .env.local.");
    test.skip(!(await supabaseAlcancavel()), "Supabase do .env.local inacessível.");
  });

  // Remove só o que o teste criou: auditoria, pacientes, usuário (leva os membros junto), organizações e convites.
  test.afterAll(async () => {
    if (process.env.E2E_SUPABASE !== "1" || !(await supabaseAlcancavel())) return;
    const admin = clienteAdmin();
    const { data } = await admin.auth.admin.listUsers({ perPage: 1000 });
    const usuarios = (data?.users ?? []).filter((u) => u.email && emailsCriados.includes(u.email));
    const ids = usuarios.map((u) => u.id);
    if (ids.length > 0) {
      const { data: vinculos } = await admin.from("membros").select("org_id").in("user_id", ids);
      const orgs = (vinculos ?? []).map((v) => v.org_id as string);
      if (orgs.length > 0) {
        await admin.from("auditoria").delete().in("org_id", orgs);
        await admin.from("pacientes").delete().in("org_id", orgs);
      }
      for (const id of ids) await admin.auth.admin.deleteUser(id);
      if (orgs.length > 0) await admin.from("organizacoes").delete().in("id", orgs);
    }
    if (codigosCriados.length) await admin.from("convites").delete().in("codigo", codigosCriados);
  });

  test("do convite ao paciente cadastrado e buscado", async ({ page }) => {
    test.setTimeout(90_000); // fluxo longo: cadastro, onboarding, paciente, busca e arquivamento
    // 1. Cadastro por convite leva ao onboarding.
    const codigo = gerarCodigoConvite();
    codigosCriados.push(codigo);
    const { error } = await clienteAdmin()
      .from("convites")
      .insert({ codigo, expira_em: new Date(Date.now() + 86_400_000).toISOString() });
    expect(error).toBeNull();
    const email = `fisio-${Date.now()}@example.com`;
    emailsCriados.push(email);
    await page.goto(`/cadastrar?convite=${codigo}`);
    await page.getByLabel("Nome").fill("Fisio Teste");
    await page.getByLabel("E-mail").fill(email);
    await page.getByLabel(/^Senha/).fill("senha-segura-123");
    await page.getByRole("checkbox").check();
    await page.getByRole("button", { name: "Criar conta" }).click();
    await page.waitForURL((u) => u.pathname === "/boas-vindas");

    // 2. Sem o nome do consultório, o formulário explica o que falta.
    await page.getByRole("button", { name: "Começar a usar" }).click();
    await expect(page.locator("main p[role=alert]")).toContainText("Informe o nome do consultório.");

    // 3. Com o nome, cria o consultório domiciliar e cai na tela Hoje.
    await page.getByRole("radio", { name: /Fisioterapia domiciliar/ }).check();
    await page.getByLabel("Nome do consultório ou estúdio").fill("Fisio Teste Domiciliar");
    await page.getByRole("button", { name: "Começar a usar" }).click();
    await page.waitForURL((u) => u.pathname === "/");
    await expect(page.getByText("Nenhum atendimento hoje.")).toBeVisible();

    // 4. No domiciliar, o paciente sem endereço é recusado; com endereço, a ficha abre.
    await page.goto("/pacientes/novo");
    await page.getByLabel("Nome", { exact: true }).fill("Lourdes Pereira");
    await page.getByRole("checkbox").check();
    await page.getByRole("button", { name: "Cadastrar paciente" }).click();
    await expect(page.locator("main p[role=alert]").first()).toContainText("Endereço é obrigatório para atendimento domiciliar.");

    await page.getByLabel("Telefone", { exact: true }).fill("(11) 98765-4321");
    await page.getByLabel("Logradouro").fill("R. Itapura");
    await page.getByLabel("Número").fill("412");
    await page.getByLabel("Bairro").fill("Tatuapé");
    await page.getByLabel("Cidade", { exact: true }).fill("São Paulo");
    await page.getByRole("button", { name: "Cadastrar paciente" }).click();
    await page.waitForURL(/\/pacientes\/[0-9a-f-]{36}$/);
    await expect(page.getByRole("heading", { name: "Lourdes Pereira" })).toBeVisible();
    await expect(page.getByRole("link", { name: "WhatsApp" })).toHaveAttribute("href", "https://wa.me/5511987654321");

    // 5. A busca acha pelo nome e mostra o estado vazio quando não há resultado.
    await page.goto("/pacientes");
    await page.getByRole("searchbox", { name: "Buscar paciente" }).fill("lour");
    await page.waitForURL(/q=lour/);
    await expect(page.getByRole("link", { name: /Lourdes Pereira/ })).toBeVisible();
    await page.getByRole("searchbox", { name: "Buscar paciente" }).fill("zzz");
    await page.waitForURL(/q=zzz/);
    await expect(page.getByText(/Nenhum paciente encontrado para "zzz"/)).toBeVisible();

    // 6. Arquivar tira da lista; "Mostrar arquivados" o traz de volta e Reativar devolve à lista.
    await page.goto("/pacientes");
    await page.getByRole("link", { name: /Lourdes Pereira/ }).click();
    page.once("dialog", (d) => d.accept());
    await page.getByRole("button", { name: "Arquivar paciente" }).click();
    await page.waitForURL((u) => u.pathname === "/pacientes");
    await expect(page.getByText("Cadastre seu primeiro paciente.")).toBeVisible();
    // Espera o redirecionamento da ação terminar antes de navegar de novo.
    await page.waitForLoadState("networkidle");
    await page.getByRole("link", { name: "Mostrar arquivados" }).click();
    await page.waitForURL(/arquivados=1/);
    await page.getByRole("link", { name: /Lourdes Pereira/ }).click();
    await expect(page.locator("h1 .em-breve")).toHaveText("arquivado");
    await page.getByRole("button", { name: "Reativar paciente" }).click();
    await page.waitForURL(/\/pacientes\/[0-9a-f-]{36}$/);
    await expect(page.getByRole("button", { name: "Arquivar paciente" })).toBeVisible();

    // 7. Links antigos da v1 e o onboarding repetido voltam para o início.
    await page.goto("/casos");
    expect(new URL(page.url()).pathname).toBe("/");
    await page.goto("/boas-vindas");
    expect(new URL(page.url()).pathname).toBe("/");
  });
});
