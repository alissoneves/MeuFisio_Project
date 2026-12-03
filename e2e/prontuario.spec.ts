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

const dataSP = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(d);

const emailsCriados: string[] = [];
const codigosCriados: string[] = [];

const SUGESTAO = {
  subjetivo: "Refere dor lombar 5/10, pior ao acordar.",
  objetivo: "Flexão de tronco limitada a 60 graus.",
  avaliacao: "Melhora parcial em relação à sessão anterior.",
  plano: "Manter cinesioterapia e orientar alongamentos.",
  dor: 5,
  condutas: ["Cinesioterapia", "TENS"],
};

test.describe("prontuário: evolução com IA, assinatura e adendo", () => {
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
        await admin.from("adendos").delete().in("org_id", orgs);
        await admin.from("evolucoes").delete().in("org_id", orgs);
        await admin.from("uso_ia").delete().in("org_id", orgs);
        await admin.from("links_publicos").delete().in("org_id", orgs);
        await admin.from("mensagens_enviadas").delete().in("org_id", orgs);
        await admin.from("modelos_mensagem").delete().in("org_id", orgs);
        await admin.from("atendimentos").delete().in("org_id", orgs);
        await admin.from("pacientes").delete().in("org_id", orgs);
        await admin.from("auditoria").delete().in("org_id", orgs);
      }
      for (const id of ids) await admin.auth.admin.deleteUser(id);
      if (orgs.length > 0) await admin.from("organizacoes").delete().in("id", orgs);
    }
    if (codigosCriados.length) await admin.from("convites").delete().in("codigo", codigosCriados);
  });

  test("do atendimento realizado à evolução assinada com adendo", async ({ page }) => {
    test.setTimeout(240_000);
    const hoje = dataSP(new Date());

    // 1. Cadastro por convite, consultório domiciliar e um paciente.
    const codigo = gerarCodigoConvite();
    codigosCriados.push(codigo);
    const { error } = await clienteAdmin()
      .from("convites")
      .insert({ codigo, expira_em: new Date(Date.now() + 86_400_000).toISOString() });
    expect(error).toBeNull();
    const email = `prontuario-${Date.now()}@example.com`;
    emailsCriados.push(email);
    await page.goto(`/cadastrar?convite=${codigo}`);
    await page.getByLabel("Nome").fill("Fisio Prontuario");
    await page.getByLabel("E-mail").fill(email);
    await page.getByLabel(/^Senha/).fill("senha-segura-123");
    await page.getByRole("checkbox").check();
    await page.getByRole("button", { name: "Criar conta" }).click();
    await page.waitForURL((u) => u.pathname === "/boas-vindas");
    await page.getByLabel("Nome do consultório ou estúdio").fill("Fisio Prontuario Domiciliar");
    await page.getByRole("button", { name: "Começar a usar" }).click();
    await page.waitForURL((u) => u.pathname === "/");

    await page.goto("/pacientes/novo");
    await page.getByLabel("Nome", { exact: true }).fill("Lourdes Pereira");
    await page.getByLabel("Logradouro").fill("R. Itapura");
    await page.getByLabel("Número").fill("412");
    await page.getByLabel("Bairro").fill("Tatuapé");
    await page.getByLabel("Cidade", { exact: true }).fill("São Paulo");
    await page.getByRole("checkbox").check();
    await page.getByRole("button", { name: "Cadastrar paciente" }).click();
    await page.waitForURL(/\/pacientes\/[0-9a-f-]{36}$/);
    const urlFicha = page.url();

    // 2. Uma visita de hoje, marcada como realizada.
    await page.goto(`/agenda/novo?d=${hoje}`);
    await page.getByLabel("Paciente").selectOption({ label: "Lourdes Pereira" });
    await page.getByLabel("Hora").fill("08:00");
    await page.getByRole("button", { name: "Agendar visita" }).click();
    await page.waitForURL(/\/agenda\?d=/);
    await page.getByRole("link", { name: /Lourdes Pereira/ }).first().click();
    await page.waitForURL(/\/agenda\/[0-9a-f-]{36}$/);
    await page.waitForLoadState("networkidle");
    await page.getByRole("button", { name: "Realizado" }).click();
    await expect(page.locator(".selo-status")).toHaveText("Realizado");

    // 3. Em Hoje, a evolução aparece como pendência.
    await page.goto("/");
    await expect(page.getByText("1 evolução para assinar")).toBeVisible();
    await page.waitForLoadState("networkidle");
    await page.getByRole("link", { name: "Registrar", exact: true }).click();
    await page.waitForURL(/\/agenda\/[0-9a-f-]{36}\/evolucao$/);
    await page.waitForLoadState("networkidle");

    // 4. Texto livre, organizado pela IA (resposta interceptada: nenhuma chamada real).
    let corpoEnviado = "";
    await page.route("**/api/ia/evolucao", async (rota) => {
      corpoEnviado = rota.request().postData() ?? "";
      await rota.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ sugestao: SUGESTAO }) });
    });
    await page.getByLabel("Texto livre ou ditado").fill("dona lourdes refere dor lombar cinco de dez pior ao acordar");
    await page.getByRole("button", { name: "Organizar com IA" }).click();
    await expect(page.getByLabel("Subjetivo")).toHaveValue(SUGESTAO.subjetivo);
    await expect(page.getByLabel("Dor (0 a 10)")).toHaveValue("5");
    await expect(page.getByText("Sugestão gerada por IA. A decisão clínica é sua.")).toBeVisible();
    await expect(page.getByText("Sugerido pela IA").first()).toBeVisible();
    expect(JSON.parse(corpoEnviado)).toMatchObject({ transcricao: expect.stringContaining("dor lombar") });

    // 5. Edita um campo, salva o rascunho e assina.
    await page.getByLabel("Plano").fill("Manter cinesioterapia, orientar alongamentos e reavaliar em 7 dias.");
    await page.getByRole("button", { name: "Salvar rascunho" }).click();
    await expect(page.getByRole("status")).toHaveText("Rascunho salvo.");
    await page.waitForLoadState("networkidle");
    page.once("dialog", (d) => void d.accept());
    await page.getByRole("button", { name: "Assinar" }).click();
    await expect(page.getByText(/Assinada em/)).toBeVisible();
    await expect(page.getByRole("button", { name: "Assinar" })).toHaveCount(0);
    await expect(page.getByText("reavaliar em 7 dias", { exact: false })).toBeVisible();

    // 6. Depois de assinada, só adendo.
    await page.waitForLoadState("networkidle");
    await page.getByLabel("Novo adendo").fill("Correção: a dor ao acordar era 6/10.");
    await page.getByRole("button", { name: "Adicionar adendo" }).click();
    await expect(page.getByText("Correção: a dor ao acordar era 6/10.")).toBeVisible();

    // 7. A ficha mostra a evolução assinada e a pendência some de Hoje.
    await page.goto(`${urlFicha}?aba=prontuario`);
    await expect(page.getByText("Assinada")).toBeVisible();
    await expect(page.getByText("Organizada com IA")).toBeVisible();
    await page.goto("/");
    await expect(page.getByText("evolução para assinar")).toHaveCount(0);
  });
});
