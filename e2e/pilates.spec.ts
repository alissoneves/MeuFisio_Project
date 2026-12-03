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

test.describe("turmas do Pilates", () => {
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
        await admin.from("mensagens_enviadas").delete().in("org_id", orgs);
        await admin.from("modelos_mensagem").delete().in("org_id", orgs);
        await admin.from("atendimentos").delete().in("org_id", orgs);
        await admin.from("turma_alunos").delete().in("org_id", orgs);
        await admin.from("turmas").delete().in("org_id", orgs);
        await admin.from("pacientes").delete().in("org_id", orgs);
        await admin.from("auditoria").delete().in("org_id", orgs);
      }
      for (const id of ids) await admin.auth.admin.deleteUser(id);
      if (orgs.length > 0) await admin.from("organizacoes").delete().in("id", orgs);
    }
    if (codigosCriados.length) await admin.from("convites").delete().in("codigo", codigosCriados);
  });

  test("turmas, aulas do mês, reposição em vaga de outra turma e saída de aluno", async ({ page }) => {
    test.setTimeout(300_000);
    const hoje = dataSP(new Date());
    const amanha = maisDias(hoje, 1);
    const mes = amanha.slice(0, 7);
    const diaDaSemana = NOMES_DIAS[new Date(`${amanha}T12:00:00Z`).getUTCDay()];

    // 1. Cadastro por convite e estúdio de Pilates.
    const codigo = gerarCodigoConvite();
    codigosCriados.push(codigo);
    const { error } = await clienteAdmin()
      .from("convites")
      .insert({ codigo, expira_em: new Date(Date.now() + 86_400_000).toISOString() });
    expect(error).toBeNull();
    const email = `pilates-${Date.now()}@example.com`;
    emailsCriados.push(email);
    await page.goto(`/cadastrar?convite=${codigo}`);
    await page.getByLabel("Nome").fill("Fisio Pilates");
    await page.getByLabel("E-mail").fill(email);
    await page.getByLabel(/^Senha/).fill("senha-segura-123");
    await page.getByRole("checkbox").check();
    await page.getByRole("button", { name: "Criar conta" }).click();
    await page.waitForURL((u) => u.pathname === "/boas-vindas");
    await page.getByLabel(/Estúdio de Pilates/).check();
    await page.getByLabel("Nome do consultório ou estúdio").fill("Estudio E2E");
    await page.getByRole("button", { name: "Começar a usar" }).click();
    await page.waitForURL((u) => u.pathname === "/");

    // 2. Dois alunos.
    for (const nome of ["Ana Aluna", "Bia Aluna"]) {
      await page.goto("/pacientes/novo");
      await page.getByLabel("Nome", { exact: true }).fill(nome);
      await page.getByRole("checkbox").check();
      await page.getByRole("button", { name: "Cadastrar aluno" }).click();
      await page.waitForURL(/\/pacientes\/[0-9a-f-]{36}$/);
    }

    // 3. Duas turmas no mesmo dia da semana de amanhã: A (1 vaga, 18h) e B (2 vagas, 19h).
    for (const [nome, hora, capacidade] of [
      ["Turma A", "18:00", "1"],
      ["Turma B", "19:00", "2"],
    ]) {
      await page.goto("/turmas/nova");
      await page.getByLabel("Nome da turma").fill(nome);
      await page.getByLabel("Dia da semana").selectOption({ label: diaDaSemana });
      await page.getByLabel("Hora").fill(hora);
      await page.getByLabel("Capacidade").fill(capacidade);
      await page.getByRole("button", { name: "Criar turma" }).click();
      await page.waitForURL(/\/turmas\/[0-9a-f-]{36}$/);
      await page.waitForLoadState("networkidle");
      const aluno = nome === "Turma A" ? "Ana Aluna" : "Bia Aluna";
      await page.getByLabel("Aluno", { exact: true }).selectOption({ label: aluno });
      await page.getByRole("button", { name: "Adicionar aluno" }).click();
      await expect(page.getByRole("button", { name: `Remover ${aluno}` })).toBeVisible();

      // Turma cheia (A: 1 de 1): não oferece mais adicionar.
      if (capacidade === "1") {
        await expect(page.getByText("Turma cheia: remova um aluno para incluir outro.")).toBeVisible();
      }

      // 4. Gera as aulas do mês e, de novo, vê que já estão geradas.
      await page.getByLabel("Mês", { exact: true }).selectOption({ value: mes });
      await page.getByRole("button", { name: "Gerar aulas" }).click();
      await expect(page.getByRole("status")).toHaveText(/aulas? criadas?\./);
      await page.waitForLoadState("networkidle");
      await page.getByRole("button", { name: "Gerar aulas" }).click();
      await expect(page.getByRole("status")).toHaveText("Aulas já geradas.");
    }

    // 5. A aula de amanhã aparece na agenda; a Ana falta e marca reposição na Turma B.
    await page.goto(`/agenda?d=${amanha}`);
    await expect(page.getByRole("link", { name: /Ana Aluna/ })).toHaveCount(1);
    await expect(page.getByRole("link", { name: /Bia Aluna/ })).toHaveCount(1);
    await page.getByRole("link", { name: /Ana Aluna/ }).click();
    await page.waitForURL(/\/agenda\/[0-9a-f-]{36}$/);
    await page.waitForLoadState("networkidle");
    await page.getByRole("button", { name: "Faltou" }).click();
    await expect(page.locator(".selo-status")).toHaveText("Faltou");
    await page.getByRole("link", { name: "Marcar reposição" }).click();
    await page.waitForURL(/\/reposicao$/);
    await page.waitForLoadState("networkidle");
    await expect(page.getByText(/Turma B · 1 vaga\b/).first()).toBeVisible();
    await page.getByRole("button", { name: /^Marcar/ }).first().click();
    await page.waitForURL(/\/agenda\?d=/);
    await expect(page.getByRole("link", { name: /Ana Aluna/ })).toHaveCount(2);

    // 6. A Bia sai da Turma B: as aulas futuras dela ficam canceladas.
    await page.goto("/turmas");
    await page.getByRole("link", { name: /Turma B/ }).click();
    await page.waitForURL(/\/turmas\/[0-9a-f-]{36}$/);
    await page.waitForLoadState("networkidle");
    await page.getByRole("button", { name: "Remover Bia Aluna" }).click();
    await expect(page.getByText("Nenhum aluno na turma ainda.")).toBeVisible();
    await expect(page.getByRole("button", { name: "Remover Bia Aluna" })).toHaveCount(0);
    await page.goto(`/agenda?d=${amanha}`);
    await expect(page.locator(".cartao-atendimento.status-cancelado", { hasText: "Bia Aluna" })).toHaveCount(1);
  });
});
