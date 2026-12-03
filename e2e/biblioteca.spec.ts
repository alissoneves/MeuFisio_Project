import { createServer, type Server } from "node:http";
import { expect, test } from "@playwright/test";
import { config } from "dotenv";
import { createClient } from "@supabase/supabase-js";
import { gerarCodigoConvite } from "../src/lib/acesso";

config({ path: ".env.local", quiet: true });

// O servidor do app precisa ter sido iniciado com YOUTUBE_API_KEY=teste e YOUTUBE_API_BASE=http://localhost:3199
// (ver o README): a busca roda no servidor, então o YouTube falso tem de ser alcançável por ele.
const PORTA_YOUTUBE = 3199;
const BUSCA = {
  items: [
    { id: { videoId: "abcdefghijk" }, snippet: { title: "Treino de equilíbrio pós-AVC", channelTitle: "Canal Fisio", thumbnails: { medium: { url: "https://i.ytimg.com/vi/abcdefghijk/mqdefault.jpg" } } } },
  ],
};
const DETALHES = { items: [{ id: "abcdefghijk", contentDetails: { duration: "PT6M12S" } }] };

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
let youtubeFalso: Server | null = null;

test.describe("biblioteca de exercícios", () => {
  test.beforeAll(async () => {
    test.skip(process.env.E2E_SUPABASE !== "1", "Defina E2E_SUPABASE=1 para rodar contra o Supabase do .env.local.");
    test.skip(!(await supabaseAlcancavel()), "Supabase do .env.local inacessível.");
    youtubeFalso = createServer((req, res) => {
      res.setHeader("content-type", "application/json");
      res.end(JSON.stringify(req.url?.includes("/videos") ? DETALHES : BUSCA));
    });
    await new Promise<void>((ok) => youtubeFalso!.listen(PORTA_YOUTUBE, ok));
  });

  test.afterAll(async () => {
    youtubeFalso?.close();
    if (process.env.E2E_SUPABASE !== "1" || !(await supabaseAlcancavel())) return;
    const admin = clienteAdmin();
    const { data } = await admin.auth.admin.listUsers({ perPage: 1000 });
    const ids = (data?.users ?? []).filter((u) => u.email && emailsCriados.includes(u.email)).map((u) => u.id);
    if (ids.length > 0) {
      const { data: vinculos } = await admin.from("membros").select("org_id").in("user_id", ids);
      const orgs = (vinculos ?? []).map((v) => v.org_id as string);
      if (orgs.length > 0) {
        await admin.from("exercicios_paciente").delete().in("org_id", orgs);
        await admin.from("exercicios").delete().in("org_id", orgs);
        await admin.from("categorias_exercicio").delete().in("org_id", orgs);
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

  test("descobre no YouTube, guarda em Neuro, adiciona ao paciente e vê na ficha", async ({ page }) => {
    test.setTimeout(240_000);
    test.skip(process.env.YOUTUBE_API_BASE !== `http://localhost:${PORTA_YOUTUBE}`, "Suba o app com YOUTUBE_API_BASE do YouTube falso.");

    const codigo = gerarCodigoConvite();
    codigosCriados.push(codigo);
    const { error } = await clienteAdmin()
      .from("convites")
      .insert({ codigo, expira_em: new Date(Date.now() + 86_400_000).toISOString() });
    expect(error).toBeNull();
    const email = `biblioteca-${Date.now()}@example.com`;
    emailsCriados.push(email);
    await page.goto(`/cadastrar?convite=${codigo}`);
    await page.getByLabel("Nome").fill("Fisio Biblioteca");
    await page.getByLabel("E-mail").fill(email);
    await page.getByLabel(/^Senha/).fill("senha-segura-123");
    await page.getByRole("checkbox").check();
    await page.getByRole("button", { name: "Criar conta" }).click();
    await page.waitForURL((u) => u.pathname === "/boas-vindas");
    await page.getByLabel("Nome do consultório ou estúdio").fill("Fisio Biblioteca Domiciliar");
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

    // Descobrir: as cinco categorias nascem no primeiro uso; Neuro busca e guarda o vídeo.
    await page.goto("/exercicios?aba=descobrir");
    await page.waitForLoadState("networkidle");
    await page.getByRole("link", { name: "Neuro" }).click();
    await page.waitForLoadState("networkidle");
    await page.getByRole("button", { name: "Buscar" }).click();
    await expect(page.getByText("Treino de equilíbrio pós-AVC")).toBeVisible();
    await expect(page.getByText("Canal Fisio · 6:12")).toBeVisible();
    await page.getByRole("button", { name: "+ Biblioteca" }).click();
    await expect(page.getByText("Na biblioteca")).toBeVisible();

    // Minha biblioteca: aparece em Neuro (1) e vai para o paciente em poucos toques.
    await page.goto("/exercicios?aba=biblioteca");
    await page.waitForLoadState("networkidle");
    await expect(page.getByRole("link", { name: "Neuro (1)" })).toBeVisible();
    await page.getByRole("button", { name: "Adicionar a paciente" }).click();
    await page.getByLabel("Observação (opcional)").fill("começar com apoio");
    await page.getByLabel("Buscar paciente").fill("Lourdes");
    await page.getByRole("button", { name: "Lourdes Pereira" }).click();
    await expect(page.getByRole("status")).toContainText("Adicionado a Lourdes Pereira.");

    // Ficha: a lista "Para o próximo atendimento" mostra o exercício e permite remover.
    await page.goto(`${urlFicha}?aba=exercicios`);
    await page.waitForLoadState("networkidle");
    const lista = page.getByRole("region", { name: "Para o próximo atendimento" });
    await expect(lista.getByText("Treino de equilíbrio pós-AVC")).toBeVisible();
    await expect(lista.getByText("começar com apoio")).toBeVisible();
    await lista.getByRole("button", { name: "Remover Treino de equilíbrio pós-AVC" }).click();
    await expect(lista.getByText("Nenhum exercício para o próximo atendimento.")).toBeVisible();
  });
});
