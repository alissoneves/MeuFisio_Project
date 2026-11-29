import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { config } from "dotenv";
import { createClient } from "@supabase/supabase-js";
import { compilarBase } from "../src/conteudo/compilar";
import { gerarCodigoConvite } from "../src/lib/acesso";
import { CACHE_TELAS, TELAS_OFFLINE } from "../src/lib/caches";

/*
 * I7 — criar e abrir casos sem internet, com o service worker LIGADO
 * (o fluxo principal o bloqueia para interceptar o conteúdo pela página).
 * Aqui o conteúdo de teste é servido por `context.route`, que no Chromium
 * também intercepta os pedidos do service worker.
 * Contra o Supabase do .env.local (E2E_SUPABASE=1); tudo é desfeito no fim.
 */

config({ path: ".env.local", quiet: true });

const pacote = compilarBase("tests/fixtures/conteudo");
const SENHA = "senha-segura-123";
const LIBERAR = ["regiao:ombro", "area:neurologica"];
const UUID = "[0-9a-f-]{36}";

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
let liberacoesAntes: { item: string; liberado: boolean }[] = [];

async function servirConteudo(ctx: BrowserContext) {
  await ctx.route("**/conteudo/atual.json", (r) => r.fulfill({ json: { versao: pacote.versao } }));
  await ctx.route(`**/conteudo/${pacote.versao}.json`, (r) => r.fulfill({ json: pacote }));
}

/** Espera o SW controlar a página e guardar as telas e o pacote (AquecerTelas). */
async function esperarTelasGuardadas(page: Page) {
  await expect
    .poll(
      () =>
        page.evaluate(
          async ({ nome, versao }) => {
            if (!navigator.serviceWorker.controller) return -1;
            const telas = (await (await caches.open(nome)).keys()).length;
            const pacoteGuardado = await caches.match(`/conteudo/${versao}.json`);
            return pacoteGuardado ? telas : -2;
          },
          { nome: CACHE_TELAS, versao: pacote.versao },
        ),
      { timeout: 30_000 },
    )
    .toBe(TELAS_OFFLINE.length);
}

test.describe("offline com service worker", () => {
  test.describe.configure({ mode: "serial" });

  test.beforeAll(async () => {
    test.skip(process.env.E2E_SUPABASE !== "1", "Defina E2E_SUPABASE=1 para rodar contra o Supabase do .env.local.");
    test.skip(!(await supabaseAlcancavel()), "Supabase do .env.local inacessível.");
    const admin = clienteAdmin();
    const { data } = await admin.from("liberacoes").select("item, liberado").in("item", LIBERAR);
    liberacoesAntes = data ?? [];
    await admin.from("liberacoes").upsert(LIBERAR.map((item) => ({ item, liberado: true })));
  });

  test.afterAll(async () => {
    if (process.env.E2E_SUPABASE !== "1" || !(await supabaseAlcancavel())) return;
    const admin = clienteAdmin();
    const { data } = await admin.auth.admin.listUsers({ perPage: 1000 });
    for (const u of data?.users ?? []) {
      if (u.email && emailsCriados.includes(u.email)) await admin.auth.admin.deleteUser(u.id); // casos: cascade
    }
    if (codigosCriados.length) await admin.from("convites").delete().in("codigo", codigosCriados);
    const existiam = new Set(liberacoesAntes.map((l) => l.item));
    await admin.from("liberacoes").delete().in("item", LIBERAR.filter((i) => !existiam.has(i)));
    if (liberacoesAntes.length) await admin.from("liberacoes").upsert(liberacoesAntes);
  });

  test("sem internet: cria investigação e avaliação, reabre, e sincroniza ao voltar", async ({ browser }) => {
    test.setTimeout(180_000);
    const admin = clienteAdmin();
    const sufixo = Date.now();

    const email = `aluna-offline-${sufixo}@example.com`;
    emailsCriados.push(email);
    const codigo = gerarCodigoConvite();
    codigosCriados.push(codigo);
    await admin.from("convites").insert({ codigo, email, expira_em: new Date(sufixo + 86_400_000).toISOString() });
    const { data: criado, error } = await admin.auth.admin.createUser({
      email,
      password: SENHA,
      email_confirm: true,
      user_metadata: { convite: codigo },
    });
    expect(error).toBeNull();
    await admin.from("perfis").update({ termos_aceitos_em: new Date().toISOString() }).eq("id", criado.user!.id);

    const ctx = await browser.newContext({ serviceWorkers: "allow" });
    await servirConteudo(ctx);
    const page = await ctx.newPage();

    // O SW instala na tela de login (antes da sessão): nenhuma página entra no cache aí.
    await page.goto("/entrar");
    await page.getByLabel("E-mail").fill(email);
    await page.getByLabel("Senha").fill(SENHA);
    await page.getByRole("button", { name: "Entrar" }).click();
    await page.waitForURL((u) => u.pathname === "/");
    await esperarTelasGuardadas(page);

    // --- Sem internet a partir daqui ---
    await ctx.setOffline(true);

    // 1. Busca na página inicial → nova investigação → caso aberto.
    const busca = page.getByRole("searchbox", { name: "Queixa ou diagnóstico" });
    await expect(page.getByRole("button", { name: "Buscar" })).toBeEnabled();
    await busca.fill("dor no ombro direito");
    await busca.press("Enter");
    // Offline o Next cai para navegação do navegador (/novo → /caso): checa o endereço,
    // sem esperar o "load" de uma navegação que a seguinte substitui.
    await expect(page).toHaveURL(new RegExp(`/investigar/caso\\?id=${UUID}$`), { timeout: 20_000 });
    const idInvestigacao = new URL(page.url()).searchParams.get("id")!;
    await page.getByRole("button", { name: "Feminino" }).click();
    await page.getByLabel("Idade", { exact: true }).fill("30");
    await page.getByRole("button", { name: "Continuar" }).click();
    await page.getByRole("button", { name: "Na frente" }).click();
    await page.getByRole("button", { name: "Não", exact: true }).click();
    await expect(page.getByText("A dor desce pelo braço?")).toBeVisible();

    // 2. Recarregar offline reabre o mesmo caso, com a resposta.
    await page.reload();
    await expect(page.getByText("A dor desce pelo braço?")).toBeVisible({ timeout: 20_000 });

    // 3. Mapa do corpo (sem região na busca) abre offline.
    await page.goto("/investigar/novo");
    await expect(page.getByRole("heading", { name: "Onde dói?" })).toBeVisible({ timeout: 20_000 });

    // 4. Avaliação nova offline.
    await page.goto("/");
    const busca2 = page.getByRole("searchbox", { name: "Queixa ou diagnóstico" });
    await expect(page.getByRole("button", { name: "Buscar" })).toBeEnabled({ timeout: 20_000 });
    await busca2.fill("AVC");
    await busca2.press("Enter");
    await expect(page).toHaveURL(new RegExp(`/avaliar/caso\\?id=${UUID}$`), { timeout: 20_000 });
    const idAvaliacao = new URL(page.url()).searchParams.get("id")!;
    await page.getByRole("button", { name: "Pular" }).click();
    await expect(page.getByRole("note", { name: "Segurança" })).toContainText("PA > 180/110 mmHg");

    // --- Internet de volta: os dois casos chegam ao servidor ---
    await ctx.setOffline(false);
    await expect
      .poll(
        async () => {
          const { data } = await admin.from("casos").select("id, estado").in("id", [idInvestigacao, idAvaliacao]);
          const inv = data?.find((c) => c.id === idInvestigacao);
          const resp = (inv?.estado as { respostas?: Record<string, string> } | undefined)?.respostas;
          return { casos: data?.length ?? 0, dorNoturna: resp?.dor_noturna ?? null };
        },
        { timeout: 30_000 },
      )
      .toEqual({ casos: 2, dorNoturna: "nao" });
    // Sem duplicatas: o reload do "online" falso (reloadOnOnline) fazia /investigar/novo criar outro caso.
    const { count } = await admin.from("casos").select("id", { count: "exact", head: true }).eq("usuario_id", criado.user!.id);
    expect(count).toBe(2);

    await ctx.close();
  });

  test("sem sessão, a tela de login nunca fica guardada no lugar das telas", async ({ browser }) => {
    const ctx = await browser.newContext({ serviceWorkers: "allow" });
    const page = await ctx.newPage();
    await page.goto("/entrar");
    // Pede o aquecimento sem sessão: tudo redireciona para /entrar e nada é guardado.
    const guardadas = await page.evaluate(async (nome) => {
      const reg = await navigator.serviceWorker.ready;
      await new Promise<void>((ok) => {
        const canal = new MessageChannel();
        canal.port1.onmessage = () => ok();
        reg.active!.postMessage({ type: "CACHE_URLS", payload: { urlsToCache: ["/", "/investigar/caso"] } }, [canal.port2]);
      });
      return (await (await caches.open(nome)).keys()).length;
    }, CACHE_TELAS);
    expect(guardadas).toBe(0);
    await ctx.close();
  });
});
