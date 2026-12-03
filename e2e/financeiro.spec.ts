import { expect, test, type Page } from "@playwright/test";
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

/** Agenda uma visita de hoje, abre o atendimento e marca como realizado. */
async function agendarERealizar(page: Page, hoje: string, hora: string, valor: string | null, tipo?: string) {
  await page.goto(`/agenda/novo?d=${hoje}`);
  await page.getByLabel("Paciente").selectOption({ label: "Lourdes Pereira" });
  await page.getByLabel("Hora").fill(hora);
  if (tipo) await page.getByLabel("Tipo").selectOption({ label: tipo });
  if (valor) await page.getByLabel("Valor (R$)").fill(valor);
  await page.getByRole("button", { name: "Agendar visita" }).click();
  await page.waitForURL(/\/agenda\?d=/);
  await page.locator(".cartao-atendimento", { hasText: hora }).first().click();
  await page.waitForURL(/\/agenda\/[0-9a-f-]{36}$/);
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "Realizado" }).click();
  await expect(page.locator(".selo-status")).toHaveText("Realizado");
}

test.describe("financeiro", () => {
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
        await admin.from("lancamentos").delete().in("org_id", orgs);
        await admin.from("mensagens_enviadas").delete().in("org_id", orgs);
        await admin.from("links_publicos").delete().in("org_id", orgs);
        await admin.from("modelos_mensagem").delete().in("org_id", orgs);
        await admin.from("atendimentos").delete().in("org_id", orgs);
        await admin.from("pacotes").delete().in("org_id", orgs);
        await admin.from("pacientes").delete().in("org_id", orgs);
        await admin.from("auditoria").delete().in("org_id", orgs);
      }
      for (const id of ids) await admin.auth.admin.deleteUser(id);
      if (orgs.length > 0) await admin.from("organizacoes").delete().in("id", orgs);
    }
    if (codigosCriados.length) await admin.from("convites").delete().in("codigo", codigosCriados);
  });

  test("a receber, pagamento, despesa, pacote, cobrança, caixa, CSV e cancelamento", async ({ page }) => {
    test.setTimeout(300_000);
    const hoje = dataSP(new Date());
    const resumo = (rotulo: string) => page.locator(".resumo-valor", { hasText: rotulo });

    // 1. Cadastro por convite, consultório e um paciente com telefone.
    const codigo = gerarCodigoConvite();
    codigosCriados.push(codigo);
    const { error } = await clienteAdmin()
      .from("convites")
      .insert({ codigo, expira_em: new Date(Date.now() + 86_400_000).toISOString() });
    expect(error).toBeNull();
    const email = `financeiro-${Date.now()}@example.com`;
    emailsCriados.push(email);
    await page.goto(`/cadastrar?convite=${codigo}`);
    await page.getByLabel("Nome").fill("Fisio Financeiro");
    await page.getByLabel("E-mail").fill(email);
    await page.getByLabel(/^Senha/).fill("senha-segura-123");
    await page.getByRole("checkbox").check();
    await page.getByRole("button", { name: "Criar conta" }).click();
    await page.waitForURL((u) => u.pathname === "/boas-vindas");
    await page.getByLabel("Nome do consultório ou estúdio").fill("Fisio Financeiro Domiciliar");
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

    // 2. Sessão de R$ 120,00 realizada: lança a receber e aparece no financeiro.
    await agendarERealizar(page, hoje, "08:00", "120,00");
    await expect(page.getByText(/Lançado a receber: R\$\s120,00/)).toBeVisible();
    await page.goto("/financeiro");
    await expect(resumo("A receber")).toContainText("120,00");
    await expect(resumo("Recebido")).toContainText("0,00");
    await page.waitForLoadState("networkidle");

    // 3. Marca como pago por pix e vê o recebido.
    await page.getByRole("button", { name: "Marcar pago" }).click();
    await page.getByLabel("Forma de pagamento").selectOption({ label: "Pix" });
    await page.getByRole("button", { name: "Confirmar pagamento" }).click();
    await expect(resumo("Recebido")).toContainText("120,00");
    await expect(resumo("A receber")).toContainText("0,00");

    // 4. Uma despesa já paga reduz o resultado.
    await page.goto("/financeiro/novo");
    await page.getByLabel("Tipo").selectOption({ label: "Despesa" });
    await page.getByLabel("Descrição").fill("Gasolina");
    await page.getByLabel("Valor", { exact: true }).fill("40");
    await page.getByLabel("Já foi pago").check();
    await page.getByLabel("Forma de pagamento").selectOption({ label: "Pix" });
    await page.getByRole("button", { name: "Salvar lançamento" }).click();
    await page.waitForURL((u) => u.pathname === "/financeiro");
    await expect(resumo("Despesas")).toContainText("40,00");
    await expect(resumo("Resultado")).toContainText("80,00");

    // 5. Pacote de 3 sessões em 3 parcelas de R$ 100,00, a primeira paga.
    await page.goto(`${urlFicha}/pacote/novo`);
    await page.getByLabel("Nome do pacote").fill("Pacote 3 sessões");
    await page.getByLabel("Quantidade de sessões").fill("3");
    await page.getByLabel("Valor total").fill("300");
    await page.getByLabel("Parcelas").selectOption("3");
    await page.getByLabel("A primeira parcela já foi paga").check();
    await page.getByLabel("Forma de pagamento").selectOption({ label: "Pix" });
    await page.getByRole("button", { name: "Vender pacote" }).click();
    await page.waitForURL(/\?aba=financeiro$/);
    await expect(page.getByText("3 de 3 sessões")).toBeVisible();
    await expect(page.getByText(/A receber: R\$\s200,00/)).toBeVisible();

    // 6. Duas sessões com valor, agora cobertas pelo pacote: baixam o saldo e não geram a receber.
    await agendarERealizar(page, hoje, "09:00", "100,00");
    await expect(page.getByText("Baixou 1 sessão do pacote Pacote 3 sessões")).toBeVisible();
    await agendarERealizar(page, hoje, "10:00", "100,00");
    await expect(page.getByText("Baixou 1 sessão do pacote Pacote 3 sessões")).toBeVisible();
    await page.goto(`${urlFicha}?aba=financeiro`);
    await expect(page.getByText("1 de 3 sessões")).toBeVisible();
    await expect(page.getByText(/A receber: R\$\s200,00/)).toBeVisible();

    // 7. Cobrança no WhatsApp: as parcelas futuras do pacote não são cobradas, só o vencido.
    await page.goto("/financeiro/a-receber");
    await expect(page.getByText("Nada vencido ainda.")).toBeVisible();
    await expect(page.getByRole("link", { name: "Cobrar no WhatsApp" })).toHaveCount(0);
    // Avaliação não consome o pacote: com valor, gera a receber já vencido (hoje).
    await agendarERealizar(page, hoje, "11:00", "50,00", "Avaliação");
    await expect(page.getByText(/Lançado a receber: R\$\s50,00/)).toBeVisible();
    await page.goto("/financeiro/a-receber");
    const cobrar = page.getByRole("link", { name: "Cobrar no WhatsApp" });
    const href = (await cobrar.getAttribute("href"))!;
    expect(href.startsWith("https://wa.me/5511987654321?text=")).toBe(true);
    expect(decodeURIComponent(href)).toMatch(/50,00/);
    expect(decodeURIComponent(href)).not.toMatch(/250,00|200,00/);

    // 8. Caixa do dia: entradas (120 + 100), saída (40) e fechamento.
    await page.goto(`/financeiro/caixa?d=${hoje}`);
    await expect(page.locator(".resumo-valor", { hasText: "Entradas" })).toContainText("220,00");
    await expect(page.locator(".resumo-valor", { hasText: "Saídas" })).toContainText("40,00");
    await expect(page.locator(".resumo-valor", { hasText: "Fechamento" })).toContainText("180,00");

    // 9. Exportar CSV do mês.
    const primeiro = `${hoje.slice(0, 8)}01`;
    const [ano, mesNum] = hoje.split("-").map(Number);
    const ultimo = `${hoje.slice(0, 8)}${new Date(Date.UTC(ano, mesNum, 0)).getUTCDate()}`;
    const csv = await page.request.get(`/financeiro/exportar?de=${primeiro}&ate=${ultimo}`);
    expect(csv.status()).toBe(200);
    expect(csv.headers()["content-type"]).toContain("text/csv");
    const corpo = await csv.text();
    expect(corpo).toContain("Vencimento;Tipo;Descrição");
    expect(corpo).toContain("Gasolina");
    expect(corpo).toContain("Atendimento");

    // 10. Cancelar a despesa devolve o resultado.
    await page.goto("/financeiro");
    await page.waitForLoadState("networkidle");
    await page.locator("li", { hasText: "Gasolina" }).getByRole("button", { name: "Cancelar lançamento" }).click();
    await page.getByRole("button", { name: "Confirmar cancelamento" }).click();
    await expect(resumo("Despesas")).toContainText("0,00");
    await expect(resumo("Resultado")).toContainText("220,00");
    await expect(page.locator("li", { hasText: "Gasolina" }).getByText("Cancelado")).toBeVisible();
  });
});
