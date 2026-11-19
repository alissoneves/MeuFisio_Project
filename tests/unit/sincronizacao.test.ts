import "fake-indexeddb/auto";
import { clear, createStore } from "idb-keyval";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { CasoLocal } from "@/lib/casos/tipos";
import {
  aoConflitar,
  definirFonteUsuario,
  guardarDoServidor,
  listarPendentes,
  obterRegistroLocal,
  salvarLocal,
  sincronizar,
  sincronizarAgora,
} from "@/lib/casos/fila-offline";
import { lerCaso } from "@/lib/casos/abrir";
import { usuarioDaSessao } from "@/lib/casos/fila-offline";

const sessao = vi.hoisted(() => ({ id: null as string | null }));
vi.mock("@/lib/supabase/navegador", () => ({
  criarClienteNavegador: () => ({
    auth: { getSession: async () => ({ data: { session: sessao.id ? { user: { id: sessao.id } } : null } }) },
  }),
}));
import { ehApiPrivada, limparCachesPrivados } from "@/lib/caches";

// Revisão final da branch: I1–I4 (perda/vazamento de casos na sincronização offline).

const ID = "77777777-7777-4777-8777-777777777777";

function caso(extra: Partial<CasoLocal> = {}): CasoLocal {
  return {
    id: ID,
    tipo: "investigacao",
    sexo: "F",
    idade: 30,
    queixa: "dor no ombro",
    regiaoId: "ombro",
    lado: "direito",
    diagnosticoId: null,
    estado: { regiaoId: "ombro", lado: "direito", respostas: {}, testes: {}, alertasVistos: [], encerrado: false },
    resultado: null,
    versaoConteudo: "v1",
    status: "em_investigacao",
    principalId: null,
    hipoteseFinal: null,
    redFlag: false,
    anotacoes: "",
    revisao: 0,
    atualizadoEm: "2026-11-01T00:00:00.000Z",
    ...extra,
  };
}

const conflito = (atual: CasoLocal) => new Response(JSON.stringify({ atual }), { status: 409 });
const ok = () => new Response(JSON.stringify({ numero: 1 }), { status: 200 });

beforeEach(async () => {
  definirFonteUsuario(async () => "u1");
  await clear(createStore("meufisio-casos", "casos"));
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe("I1: cópia do servidor velha (cache do SW) não substitui a local mais nova", () => {
  it("lerCaso prefere a cópia local não pendente quando ela tem revisao maior", async () => {
    await guardarDoServidor(caso({ revisao: 9, anotacoes: "nova" }));
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ caso: caso({ revisao: 3, anotacoes: "velha" }) }))));
    expect(await lerCaso(ID)).toMatchObject({ revisao: 9, anotacoes: "nova" });
  });

  it("o service worker nunca guarda /api/ em cache", () => {
    const u = (p: string) => new URL(p, "https://meufisio.com.br");
    expect(ehApiPrivada(u("/api/casos/abc"), true)).toBe(true);
    expect(ehApiPrivada(u("/api/casos/parecidos?texto=x"), true)).toBe(true);
    expect(ehApiPrivada(u("/conteudo/atual.json"), true)).toBe(false);
    expect(ehApiPrivada(u("/api/casos/abc"), false)).toBe(false);
  });
});

describe("I2: conflito avisado, sem aviso falso em reenvio idêntico", () => {
  it("409 com o mesmo conteúdo que enviamos (resposta perdida e reenvio) não é conflito", async () => {
    await salvarLocal(caso({ anotacoes: "x" }));
    const enviado = (await listarPendentes())[0];
    const servidor = { ...enviado, estado: { encerrado: false, alertasVistos: [], testes: {}, respostas: {}, lado: "direito", regiaoId: "ombro" }, atualizadoEm: "outra", numero: 4, criadoEm: "c" } as CasoLocal;
    const r = await sincronizar(async () => conflito(servidor));
    expect(r.conflitos).toEqual([]);
    expect(await obterRegistroLocal(ID)).toMatchObject({ pendente: false });
  });

  it("conflito real chega aos ouvintes de aoConflitar via sincronizarAgora", async () => {
    await salvarLocal(caso({ anotacoes: "meu" }));
    const ouvinte = vi.fn();
    const parar = aoConflitar(ouvinte);
    const atual = caso({ revisao: 5, anotacoes: "do outro aparelho" });
    const r = await sincronizarAgora(async () => conflito(atual));
    parar();
    expect(r.conflitos.map((c) => c.id)).toEqual([ID]);
    expect(ouvinte).toHaveBeenCalledWith([atual]);
  });
});

describe("I3: 409 atrasado não apaga edição pendente mais nova; uma sincronização por vez", () => {
  it("mantém a cópia pendente mais nova quando o 409 traz versão mais velha que ela", async () => {
    await salvarLocal(caso()); // revisao 1
    const r = await sincronizar(async (c) => {
      await salvarLocal({ ...c, anotacoes: "toque 2" }); // revisao 2
      await salvarLocal({ ...c, anotacoes: "toque 3" }); // revisao 3, pendente
      return conflito(caso({ revisao: 2, anotacoes: "toque 2" })); // servidor já tem a 2
    });
    expect(r.conflitos).toEqual([]);
    expect(await obterRegistroLocal(ID)).toMatchObject({ pendente: true, caso: { revisao: 3, anotacoes: "toque 3" } });
  });

  it("chamadas simultâneas de sincronizarAgora não enviam em paralelo", async () => {
    await salvarLocal(caso());
    let emVoo = 0;
    let maximo = 0;
    const enviar = vi.fn(async () => {
      emVoo++;
      maximo = Math.max(maximo, emVoo);
      await new Promise((r) => setTimeout(r, 10));
      emVoo--;
      return ok();
    });
    const a = sincronizarAgora(enviar);
    await salvarLocal({ ...caso(), anotacoes: "segundo toque" });
    const b = sincronizarAgora(enviar);
    await Promise.all([a, b]);
    expect(maximo).toBe(1);
    expect(await listarPendentes()).toEqual([]);
  });
});

describe("I4: casos pertencem a quem os salvou", () => {
  it("pendentes de outro usuário não são listados, abertos nem enviados", async () => {
    definirFonteUsuario(async () => "aluna-a");
    await salvarLocal(caso({ anotacoes: "da A" }));
    definirFonteUsuario(async () => "aluna-b");
    expect(await listarPendentes()).toEqual([]);
    expect(await obterRegistroLocal(ID)).toBeUndefined();
    const enviar = vi.fn(async () => ok());
    await sincronizar(enviar);
    expect(enviar).not.toHaveBeenCalled();
    definirFonteUsuario(async () => "aluna-a");
    expect((await listarPendentes()).map((c) => c.anotacoes)).toEqual(["da A"]);
  });

  it("sem usuário identificado, nada é listado nem enviado", async () => {
    await salvarLocal(caso());
    definirFonteUsuario(async () => null);
    expect(await listarPendentes()).toEqual([]);
  });

  it("limparCachesPrivados apaga os caches de páginas/API e mantém precache e conteúdo", async () => {
    const nomes = ["serwist-precache-v2-x", "meufisio-conteudo", "meufisio-conteudo-atual", "pages", "pages-rsc", "apis", "others"];
    const apagados: string[] = [];
    vi.stubGlobal("caches", {
      keys: async () => nomes,
      delete: async (n: string) => (apagados.push(n), true),
    });
    await limparCachesPrivados();
    expect(apagados.sort()).toEqual(["apis", "others", "pages", "pages-rsc"]);
  });
});

describe("usuarioDaSessao", () => {
  it("offline com token vencido (sessão nula) usa o último usuário conhecido no aparelho", async () => {
    sessao.id = "u-a";
    expect(await usuarioDaSessao()).toBe("u-a");
    sessao.id = null;
    expect(await usuarioDaSessao()).toBe("u-a");
  });

  it("troca de conta apaga os caches de páginas", async () => {
    const apagados: string[] = [];
    vi.stubGlobal("caches", { keys: async () => ["pages"], delete: async (n: string) => (apagados.push(n), true) });
    sessao.id = "u-a";
    await usuarioDaSessao();
    expect(apagados).toEqual([]);
    sessao.id = "u-b";
    expect(await usuarioDaSessao()).toBe("u-b");
    await vi.waitFor(() => expect(apagados).toEqual(["pages"]));
  });
});
