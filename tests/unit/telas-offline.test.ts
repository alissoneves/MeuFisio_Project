import { describe, expect, it, vi } from "vitest";
import { semCachesPrivados, ehDownloadPrivado, chaveDaTela, CACHE_TELAS, descartarTelasDeOutraVersao, ehTelaOffline, limparCachesPrivados, respostaDeTelaGuardavel, TELAS_OFFLINE } from "@/lib/caches";
import { rotaAvaliacao, rotaInvestigacao, rotaNovaAvaliacao, rotaNovaInvestigacao } from "@/lib/rotas";

/*
 * I7: criar e abrir um caso sem internet. As telas de caso são páginas fixas
 * (o id e os filtros vão na query, lidos no navegador), guardadas pelo SW
 * depois do login e servidas offline para qualquer query.
 */

const ORIGEM = "https://meufisio.test";

function pedido(caminho: string, init: { modo?: RequestMode; metodo?: string; rsc?: boolean } = {}) {
  const url = new URL(caminho, ORIGEM);
  const headers = new Headers(init.rsc ? { RSC: "1" } : {});
  return { url, sameOrigin: url.origin === ORIGEM, request: { method: init.metodo ?? "GET", mode: init.modo ?? "navigate", headers } };
}

describe("rotas das telas de caso", () => {
  it("o id do caso vai na query, não no caminho", () => {
    expect(rotaInvestigacao("abc")).toBe("/investigar/caso?id=abc");
    expect(rotaAvaliacao("abc")).toBe("/avaliar/caso?id=abc");
  });

  it("nova investigação: só os parâmetros presentes", () => {
    expect(rotaNovaInvestigacao({})).toBe("/investigar/novo");
    expect(rotaNovaInvestigacao({ texto: "dor no ombro", regiao: "ombro", lado: "direito" })).toBe(
      "/investigar/novo?texto=dor+no+ombro&regiao=ombro&lado=direito",
    );
    expect(rotaNovaInvestigacao({ regiao: "ombro" })).toBe("/investigar/novo?regiao=ombro");
  });

  it("nova avaliação: diagnóstico e texto na query", () => {
    expect(rotaNovaAvaliacao("avc_subagudo")).toBe("/avaliar/nova?diagnostico=avc_subagudo");
    expect(rotaNovaAvaliacao("avc_subagudo", "pós AVC")).toBe("/avaliar/nova?diagnostico=avc_subagudo&texto=p%C3%B3s+AVC");
  });

  it("todas as rotas de criar/abrir caso são telas guardadas para offline", () => {
    for (const r of [rotaInvestigacao("x"), rotaAvaliacao("x"), rotaNovaInvestigacao({ regiao: "ombro" }), rotaNovaAvaliacao("d"), "/", "/avaliar"]) {
      expect(TELAS_OFFLINE).toContain(new URL(r, ORIGEM).pathname);
    }
  });
});

describe("ehTelaOffline (regra do SW)", () => {
  it("navegação para uma tela guardada, com qualquer query", () => {
    expect(ehTelaOffline(pedido("/investigar/caso?id=123"))).toBe(true);
    expect(ehTelaOffline(pedido("/investigar/novo?texto=x&regiao=ombro"))).toBe(true);
    expect(ehTelaOffline(pedido("/avaliar/nova?diagnostico=d"))).toBe(true);
    expect(ehTelaOffline(pedido("/"))).toBe(true);
  });

  it("o aquecimento pelo app (pedido comum, não navegação) também passa pela regra", () => {
    expect(ehTelaOffline(pedido("/avaliar/caso", { modo: "cors" }))).toBe(true);
  });

  it("payload RSC, outras páginas, outra origem e POST ficam fora", () => {
    expect(ehTelaOffline(pedido("/investigar/caso?id=1", { rsc: true }))).toBe(false);
    expect(ehTelaOffline(pedido("/investigar/caso?id=1&_rsc=abc"))).toBe(false);
    expect(ehTelaOffline(pedido("/casos/123"))).toBe(false);
    expect(ehTelaOffline(pedido("/admin/convites"))).toBe(false);
    expect(ehTelaOffline({ ...pedido("/avaliar"), sameOrigin: false })).toBe(false);
    expect(ehTelaOffline(pedido("/avaliar", { metodo: "POST" }))).toBe(false);
  });

  it("uma entrada por tela: a chave ignora a query", () => {
    expect(chaveDaTela(`${ORIGEM}/investigar/caso?id=1`)).toBe(`${ORIGEM}/investigar/caso`);
    expect(chaveDaTela(`${ORIGEM}/investigar/caso?id=2`)).toBe(chaveDaTela(`${ORIGEM}/investigar/caso`));
  });

  it("só guarda a página de verdade: redirecionamento (ex.: para /entrar) ou erro não", () => {
    expect(respostaDeTelaGuardavel({ status: 200, redirected: false, type: "basic" })).toBe(true);
    expect(respostaDeTelaGuardavel({ status: 200, redirected: true, type: "basic" })).toBe(false);
    expect(respostaDeTelaGuardavel({ status: 307, redirected: false, type: "opaqueredirect" })).toBe(false);
    expect(respostaDeTelaGuardavel({ status: 500, redirected: false, type: "basic" })).toBe(false);
  });

  it("ao sair, as telas guardadas (têm o nome do usuário) são apagadas", async () => {
    const apagados: string[] = [];
    vi.stubGlobal("caches", {
      keys: async () => ["serwist-precache-v2-x", "meufisio-conteudo", CACHE_TELAS],
      delete: async (n: string) => (apagados.push(n), true),
    });
    await limparCachesPrivados();
    expect(apagados).toEqual([CACHE_TELAS]);
    vi.unstubAllGlobals();
  });

  it("SW novo (deploy) descarta as telas guardadas pela versão anterior, que apontam para assets removidos", async () => {
    const apagados: string[] = [];
    const api = { delete: async (n: string) => (apagados.push(n), true) };
    await descartarTelasDeOutraVersao(api);
    expect(apagados).toEqual([CACHE_TELAS]);
  });
});

describe("ehDownloadPrivado", () => {
  it("exportação e PDF do relatório do paciente só vão pela rede", () => {
    expect(ehDownloadPrivado(new URL("https://x/pacientes/abc/exportar"), true)).toBe(true);
    expect(ehDownloadPrivado(new URL("https://x/pacientes/abc/relatorio/pdf"), true)).toBe(true);
  });
  it("não pega outras páginas nem outras origens", () => {
    expect(ehDownloadPrivado(new URL("https://x/pacientes/abc"), true)).toBe(false);
    expect(ehDownloadPrivado(new URL("https://x/pacientes/abc/relatorio"), true)).toBe(false);
    expect(ehDownloadPrivado(new URL("https://x/pacientes/abc/exportar"), false)).toBe(false);
  });
});

describe("semCachesPrivados", () => {
  const entrada = (cacheName: string | null) => ({ matcher: /x/, handler: cacheName ? { cacheName } : {} });

  it("tira do cache padrão tudo o que guardaria páginas, RSC, JSON de dados e respostas genéricas", () => {
    const todas = ["pages", "pages-rsc", "pages-rsc-prefetch", "others", "next-data", "static-image-assets", "next-static-js-assets"].map(entrada);
    const restantes = semCachesPrivados(todas).map((e) => (e.handler as { cacheName: string }).cacheName);
    expect(restantes).toEqual(["static-image-assets", "next-static-js-assets"]);
  });

  it("mantém entradas sem nome de cache (regras que só deixam passar)", () => {
    expect(semCachesPrivados([entrada(null)])).toHaveLength(1);
  });

  it("anexos do prontuário (redirecionamento para a URL assinada) só vão pela rede", () => {
    expect(ehDownloadPrivado(new URL("https://x/pacientes/abc/anexos/def"), true)).toBe(true);
    expect(ehDownloadPrivado(new URL("https://x/pacientes/abc/anexos"), true)).toBe(false);
  });

  it("financeiro/exportar (CSV com nomes e valores) também só vai pela rede", () => {
    expect(ehDownloadPrivado(new URL("https://x/financeiro/exportar"), true)).toBe(true);
  });
});
