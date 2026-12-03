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

const SP = "America/Sao_Paulo";
const dataSP = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: SP }).format(d);
const maisDias = (data: string, n: number) => new Date(Date.parse(`${data}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
const NOMES_DIAS = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];

const emailsCriados: string[] = [];
const codigosCriados: string[] = [];

test.describe("agenda e confirmação pelo paciente", () => {
  test.beforeAll(async () => {
    test.skip(process.env.E2E_SUPABASE !== "1", "Defina E2E_SUPABASE=1 para rodar contra o Supabase do .env.local.");
    test.skip(!(await supabaseAlcancavel()), "Supabase do .env.local inacessível.");
  });

  // Remove só o que o teste criou, na ordem das dependências; a auditoria vai por último
  // porque apagar atendimentos e pacientes grava novas linhas nela.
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

  test("agenda recorrente, conflito, confirmação pelo link e modelo editado", async ({ page, browser }) => {
    test.setTimeout(240_000);
    const hoje = dataSP(new Date());
    const amanha = maisDias(hoje, 1);
    const diaDaSemana = NOMES_DIAS[new Date(`${amanha}T12:00:00Z`).getUTCDay()];

    // 1. Cadastro por convite, consultório domiciliar e um paciente com telefone e endereço.
    const codigo = gerarCodigoConvite();
    codigosCriados.push(codigo);
    const { error } = await clienteAdmin()
      .from("convites")
      .insert({ codigo, expira_em: new Date(Date.now() + 86_400_000).toISOString() });
    expect(error).toBeNull();
    const email = `agenda-${Date.now()}@example.com`;
    emailsCriados.push(email);
    await page.goto(`/cadastrar?convite=${codigo}`);
    await page.getByLabel("Nome").fill("Fisio Agenda");
    await page.getByLabel("E-mail").fill(email);
    await page.getByLabel(/^Senha/).fill("senha-segura-123");
    await page.getByRole("checkbox").check();
    await page.getByRole("button", { name: "Criar conta" }).click();
    await page.waitForURL((u) => u.pathname === "/boas-vindas");
    await page.getByLabel("Nome do consultório ou estúdio").fill("Fisio Agenda Domiciliar");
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

    // 2. Pela ficha: agenda uma visita de amanhã às 09:30, repetindo toda semana por duas semanas.
    await page.waitForLoadState("networkidle");
    await page.getByRole("link", { name: "Agendar visita" }).click();
    await page.waitForURL(/\/agenda\/novo\?paciente=/);
    await page.getByLabel("Data").fill(amanha);
    await page.getByLabel("Hora").fill("09:30");
    await page.getByLabel("Repetir toda semana").check();
    await page.getByLabel(diaDaSemana).check();
    await page.getByLabel("Repetir até").fill(maisDias(amanha, 14));
    await page.getByRole("button", { name: "Agendar visita" }).click();
    await page.waitForURL(/\/agenda\?d=/);
    await expect(page.getByRole("link", { name: /Lourdes Pereira/ })).toHaveCount(1);

    // 3. Outra visita no mesmo horário: avisa do conflito e agenda mesmo assim.
    await page.waitForLoadState("networkidle");
    await page.goto(`/agenda/novo?d=${amanha}`);
    await page.getByLabel("Paciente").selectOption({ label: "Lourdes Pereira" });
    await page.getByLabel("Hora").fill("09:30");
    await page.getByRole("button", { name: "Agendar visita" }).click();
    await expect(page.locator("main [role=alert]").first()).toContainText("Já existe atendimento nesse horário");
    await page.getByRole("button", { name: "Agendar mesmo assim" }).click();
    await page.waitForURL(/\/agenda\?d=/);
    await expect(page.getByRole("link", { name: /Lourdes Pereira/ })).toHaveCount(2);

    // Uma visita para hoje à noite, para o trajeto da tela Hoje.
    await page.waitForLoadState("networkidle");
    await page.goto(`/agenda/novo?d=${hoje}`);
    await page.getByLabel("Paciente").selectOption({ label: "Lourdes Pereira" });
    await page.getByLabel("Hora").fill("23:00");
    await page.getByRole("button", { name: "Agendar visita" }).click();
    await page.waitForURL(/\/agenda\?d=/);

    // 4. Abre a primeira visita de amanhã e gera o link de confirmação no texto do WhatsApp.
    await page.goto(`/agenda?d=${amanha}`);
    await page.getByRole("link", { name: /Lourdes Pereira/ }).first().click();
    await page.waitForURL(/\/agenda\/[0-9a-f-]{36}$/);
    const urlDetalhe = page.url();
    await page.waitForLoadState("networkidle");
    await page.getByRole("button", { name: "Gerar link de confirmação" }).click();
    const linkConfirmacao = page.getByRole("link", { name: "Confirmação" });
    await expect(linkConfirmacao).toHaveAttribute("href", /%2Fc%2F/);
    const href = (await linkConfirmacao.getAttribute("href"))!;
    expect(href.startsWith("https://wa.me/5511987654321?text=")).toBe(true);
    const caminho = /\/c\/[A-Za-z0-9_-]{43}/.exec(decodeURIComponent(href))![0];

    // 5. O paciente, sem login, abre o link: vê só o primeiro nome e confirma.
    const origem = new URL(page.url()).origin;
    const contexto = await browser.newContext();
    const paciente = await contexto.newPage();
    await paciente.goto(`${origem}${caminho}`);
    await expect(paciente.getByRole("heading")).toContainText("Lourdes, confirma");
    await expect(paciente.getByRole("heading")).toContainText("confirma sua visita");
    const textoPublico = await paciente.locator("body").innerText();
    expect(textoPublico).not.toContain("Pereira");
    expect(textoPublico).not.toContain("Itapura");
    await paciente.getByRole("button", { name: "Confirmar" }).click();
    await expect(paciente.getByText("Presença confirmada.")).toBeVisible();

    // 6. O profissional vê o atendimento confirmado.
    await page.goto(urlDetalhe);
    await expect(page.locator(".selo-status")).toHaveText("Confirmado");

    // 7. Marca como faltou; o link deixa de valer.
    await page.waitForLoadState("networkidle");
    await page.getByRole("button", { name: "Faltou" }).click();
    await expect(page.locator(".selo-status")).toHaveText("Faltou");
    await paciente.goto(`${origem}${caminho}`);
    await expect(paciente.getByText("Link inválido ou expirado.")).toBeVisible();

    // 8. Token que não existe: a mesma resposta, sem dados.
    const resposta = await paciente.goto(`${origem}/c/token-que-nao-existe`);
    expect(resposta?.status()).toBe(200);
    await expect(paciente.getByText("Link inválido ou expirado.")).toBeVisible();
    await contexto.close();

    // 9. Edita o modelo de lembrete e vê o texto novo no detalhe da outra visita (ainda agendada).
    await page.goto("/mais/mensagens");
    await page.getByLabel("Lembrete", { exact: true }).fill("Lembrete personalizado de {primeiro_nome}");
    await page
      .locator("section", { has: page.getByLabel("Lembrete", { exact: true }) })
      .getByRole("button", { name: "Salvar" })
      .click();
    await expect(page.getByRole("status")).toHaveText("Salvo.");
    await page.goto(`/agenda?d=${amanha}`);
    await page.locator(".cartao-atendimento.status-agendado").first().click();
    await page.waitForURL(/\/agenda\/[0-9a-f-]{36}$/);
    await page.waitForLoadState("networkidle");
    // Duas visitas no mesmo horário saem em ordem indefinida: a que abriu pode ainda não ter o link de confirmação,
    // e as mensagens com link só ficam disponíveis depois de gerá-lo (era a causa do teste instável).
    const gerarLink = page.getByRole("button", { name: "Gerar link de confirmação" });
    if ((await gerarLink.count()) > 0) await gerarLink.click();
    const hrefLembrete = (await page.getByRole("link", { name: "Lembrete" }).getAttribute("href"))!;
    expect(decodeURIComponent(hrefLembrete.split("?text=")[1])).toContain("Lembrete personalizado de Lourdes");

    // 10. A tela Hoje mostra o trajeto do dia e o lembrete de amanhã que falta enviar.
    await page.goto("/");
    await expect(page.getByRole("list", { name: "Trajeto do dia" })).toContainText("Lourdes Pereira");
    await expect(page.getByText("1 lembrete de amanhã para enviar")).toBeVisible();
  });
});
