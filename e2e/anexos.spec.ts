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

// PNG de 1x1 pixel, válido.
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);

test.describe("anexos e IA sobre o histórico", () => {
  test.beforeAll(async () => {
    test.skip(process.env.E2E_SUPABASE !== "1", "Defina E2E_SUPABASE=1 para rodar contra o Supabase do .env.local.");
    test.skip(!(await supabaseAlcancavel()), "Supabase do .env.local inacessível.");
  });

  // Remove só o que o teste criou: arquivos do bucket, linhas e usuário; a auditoria vai por último.
  test.afterAll(async () => {
    if (process.env.E2E_SUPABASE !== "1" || !(await supabaseAlcancavel())) return;
    const admin = clienteAdmin();
    const { data } = await admin.auth.admin.listUsers({ perPage: 1000 });
    const ids = (data?.users ?? []).filter((u) => u.email && emailsCriados.includes(u.email)).map((u) => u.id);
    if (ids.length > 0) {
      const { data: vinculos } = await admin.from("membros").select("org_id").in("user_id", ids);
      const orgs = (vinculos ?? []).map((v) => v.org_id as string);
      if (orgs.length > 0) {
        const { data: anexos } = await admin.from("anexos").select("caminho").in("org_id", orgs);
        const caminhos = (anexos ?? []).map((a) => a.caminho as string);
        if (caminhos.length) await admin.storage.from("prontuario").remove(caminhos);
        await admin.from("anexos").delete().in("org_id", orgs);
        await admin.from("uso_ia").delete().in("org_id", orgs);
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

  test("anexa foto, recusa arquivo falso, abre por URL assinada e mostra a ajuda da IA sem chave", async ({ page }) => {
    test.setTimeout(180_000);

    // 1. Cadastro por convite, consultório e um paciente.
    const codigo = gerarCodigoConvite();
    codigosCriados.push(codigo);
    const { error } = await clienteAdmin()
      .from("convites")
      .insert({ codigo, expira_em: new Date(Date.now() + 86_400_000).toISOString() });
    expect(error).toBeNull();
    const email = `anexos-${Date.now()}@example.com`;
    emailsCriados.push(email);
    await page.goto(`/cadastrar?convite=${codigo}`);
    await page.getByLabel("Nome").fill("Fisio Anexos");
    await page.getByLabel("E-mail").fill(email);
    await page.getByLabel(/^Senha/).fill("senha-segura-123");
    await page.getByRole("checkbox").check();
    await page.getByRole("button", { name: "Criar conta" }).click();
    await page.waitForURL((u) => u.pathname === "/boas-vindas");
    await page.getByLabel("Nome do consultório ou estúdio").fill("Fisio Anexos Domiciliar");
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

    // 2. Aba Prontuário: sem anexos; anexa uma foto de verdade.
    await page.goto(`${urlFicha}?aba=prontuario`);
    await page.waitForLoadState("networkidle");
    await expect(page.getByText("Nenhum anexo ainda.")).toBeVisible();
    await page.getByLabel("Arquivo (foto ou PDF, até 4 MB)").setInputFiles({ name: "Joelho esquerdo.png", mimeType: "image/png", buffer: PNG });
    await page.getByRole("button", { name: "Anexar" }).click();
    const abrir = page.getByRole("link", { name: "Abrir Joelho esquerdo.png" });
    await expect(abrir).toBeVisible({ timeout: 20_000 });

    // 3. Arquivo falso (executável com nome e tipo de imagem): recusado na tela, sem entrar na lista.
    await page.getByLabel("Arquivo (foto ou PDF, até 4 MB)").setInputFiles({
      name: "foto.png",
      mimeType: "image/png",
      buffer: Buffer.from([0x4d, 0x5a, 0x90, 0x00, 0x03, 0x00, 0x00, 0x00]),
    });
    await page.getByRole("button", { name: "Anexar" }).click();
    await expect(page.getByRole("alert").filter({ hasText: "Envie uma foto" })).toBeVisible();
    await expect(page.getByRole("link", { name: /Abrir foto\.png/ })).toHaveCount(0);

    // 4. Abrir: a rota responde com redirecionamento para uma URL assinada que entrega a imagem.
    const href = (await abrir.getAttribute("href"))!;
    const resposta = await page.request.get(href, { maxRedirects: 0 });
    expect(resposta.status()).toBe(302);
    expect(resposta.headers()["cache-control"]).toBe("no-store");
    const assinada = resposta.headers()["location"];
    expect(assinada).toContain("/storage/v1/object/sign/prontuario/");
    const arquivo = await fetch(assinada);
    expect(arquivo.status).toBe(200);
    expect(arquivo.headers.get("content-type")).toContain("image/png");
    expect((await arquivo.arrayBuffer()).byteLength).toBe(PNG.length);

    // 5. O bucket é privado: o endereço público do mesmo arquivo não abre.
    const caminhoNoBucket = new URL(assinada).pathname.split("/object/sign/prontuario/")[1];
    const publico = await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/prontuario/${caminhoNoBucket}`);
    expect(publico.status).not.toBe(200);

    // 6. Anexo que não existe (ou de outro paciente): 404.
    const inexistente = await page.request.get(`${urlFicha}/anexos/00000000-0000-4000-8000-000000000000`, { maxRedirects: 0 });
    expect(inexistente.status()).toBe(404);

    // 7. IA sobre o histórico: sem chave configurada, a mensagem é clara e nada quebra.
    await page.getByRole("button", { name: "Resumir histórico" }).click();
    await expect(page.getByRole("region", { name: "IA sobre o histórico" }).getByRole("alert")).toContainText("A IA não está configurada.");
    await expect(page.getByRole("button", { name: "Sugerir objetivos e plano" })).toBeEnabled();
  });
});
