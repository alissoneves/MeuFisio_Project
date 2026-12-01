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

test.describe("exercícios", () => {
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
        await admin.from("registros_execucao").delete().in("org_id", orgs);
        await admin.from("programa_itens").delete().in("org_id", orgs);
        await admin.from("programas").delete().in("org_id", orgs);
        await admin.from("exercicios").delete().in("org_id", orgs);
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

  test("biblioteca, programa, link, paciente marca sem login, adesão e encerramento", async ({ page, browser, baseURL }) => {
    test.setTimeout(240_000);

    // 1. Cadastro por convite, consultório e um paciente com telefone.
    const codigo = gerarCodigoConvite();
    codigosCriados.push(codigo);
    const { error } = await clienteAdmin()
      .from("convites")
      .insert({ codigo, expira_em: new Date(Date.now() + 86_400_000).toISOString() });
    expect(error).toBeNull();
    const email = `exercicios-${Date.now()}@example.com`;
    emailsCriados.push(email);
    await page.goto(`/cadastrar?convite=${codigo}`);
    await page.getByLabel("Nome").fill("Fisio Exercícios");
    await page.getByLabel("E-mail").fill(email);
    await page.getByLabel(/^Senha/).fill("senha-segura-123");
    await page.getByRole("checkbox").check();
    await page.getByRole("button", { name: "Criar conta" }).click();
    await page.waitForURL((u) => u.pathname === "/boas-vindas");
    await page.getByLabel("Nome do consultório ou estúdio").fill("Fisio Exercícios Domiciliar");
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

    // 2. Biblioteca vazia: orienta; cadastra um exercício com vídeo.
    await page.goto(`${urlFicha}/programa/novo`);
    await expect(page.getByText(/A biblioteca está vazia/)).toBeVisible();
    await page.goto("/exercicios");
    await expect(page.getByText(/Nenhum exercício cadastrado ainda/)).toBeVisible();
    await page.goto("/exercicios/novo");
    await page.waitForLoadState("networkidle");
    await page.getByLabel("Nome do exercício").fill("Ponte");
    await page.getByLabel("Região do corpo").fill("Quadril");
    await page.getByLabel("Objetivo").selectOption({ label: "Força" });
    await page.getByLabel("Nível").selectOption({ label: "Iniciante" });
    await page.getByLabel("Instruções (opcional)").fill("Deitada, suba o quadril devagar.");
    await page.getByLabel("Vídeo do YouTube (opcional)").fill("https://youtu.be/dQw4w9WgXcQ");
    await page.getByRole("button", { name: "Salvar exercício" }).click();
    await page.waitForURL((u) => u.pathname === "/exercicios");
    await expect(page.getByText("Ponte")).toBeVisible();
    await expect(page.getByText(/com vídeo/)).toBeVisible();

    // 3. Programa para todos os dias da semana (hoje é dia de treino).
    await page.goto(`${urlFicha}/programa/novo`);
    await page.waitForLoadState("networkidle");
    await page.getByLabel("Nome do programa").fill("Fase 1");
    for (const dia of ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"]) {
      await page.getByRole("checkbox", { name: dia }).check();
    }
    await page.getByLabel("Exercício 1", { exact: true }).selectOption({ label: "Ponte" });
    await page.getByLabel("Séries do exercício 1").fill("3");
    await page.getByLabel("Repetições do exercício 1").fill("10");
    await page.getByRole("button", { name: "Criar programa" }).click();
    await page.waitForURL(/\?aba=exercicios$/);
    const cartao = page.getByRole("region", { name: "Programa Fase 1" });
    await expect(cartao.getByText("Ponte")).toBeVisible();
    await expect(cartao.getByText("3 séries de 10 repetições")).toBeVisible();
    await expect(cartao.getByText(/Adesão da semana: 0 de \d+ dias \(0%\)/)).toBeVisible();

    // 4. Gera o link e confere a mensagem do WhatsApp.
    await page.waitForLoadState("networkidle");
    await cartao.getByRole("button", { name: /^Gerar link/ }).click();
    const href = (await cartao.getByRole("link", { name: "Enviar no WhatsApp" }).getAttribute("href"))!;
    expect(href.startsWith("https://wa.me/5511987654321?text=")).toBe(true);
    const link = decodeURIComponent(href).match(/https?:\/\/\S+\/p\/[A-Za-z0-9_-]{43}/)![0];

    // 5. O paciente abre o link sem login, marca o exercício, informa a dor e salva.
    const contexto = await browser.newContext({ baseURL });
    const paciente = await contexto.newPage();
    await paciente.goto(link);
    await expect(paciente.getByRole("heading", { name: "Seus exercícios de hoje" })).toBeVisible();
    await expect(paciente.getByText("Pereira")).toHaveCount(0);
    await expect(paciente.getByText("3 séries de 10 repetições")).toBeVisible();
    await expect(paciente.getByTitle("Vídeo: Ponte")).toBeVisible();
    await paciente.waitForLoadState("networkidle");
    await paciente.getByRole("button", { name: "Fiz: Ponte" }).click();
    await paciente.getByRole("button", { name: "4", exact: true }).click();
    await paciente.getByLabel("Comentário (opcional)").fill("Senti um pouco no começo");
    await paciente.getByRole("button", { name: "Salvar o dia" }).click();
    await expect(paciente.getByRole("status")).toContainText("Registrado. Bom trabalho, Lourdes.");

    // 6. Ao reabrir, o que foi marcado continua marcado.
    await paciente.goto(link);
    await expect(paciente.getByRole("button", { name: "Fiz: Ponte" })).toHaveAttribute("aria-pressed", "true");

    // 7. O profissional vê a adesão e a dor.
    await page.goto(`${urlFicha}?aba=exercicios`);
    const visto = page.getByRole("region", { name: "Programa Fase 1" });
    await expect(visto.getByText(/Adesão da semana: 1 de \d+ dias/)).toBeVisible();
    await expect(visto.getByText("Última dor informada: 4/10")).toBeVisible();

    // 8. Encerrar o programa invalida o link do paciente.
    await page.waitForLoadState("networkidle");
    await visto.getByRole("button", { name: "Encerrar programa Fase 1" }).click();
    await expect(page.getByText("Encerrado")).toBeVisible();
    await paciente.goto(link);
    await expect(paciente.getByText("Link inválido ou expirado.")).toBeVisible();
    await contexto.close();
  });
});
