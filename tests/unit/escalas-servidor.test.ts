import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const lido = vi.hoisted(() => ({ leituras: [] as string[] }));
vi.mock("node:fs/promises", () => ({
  readFile: async (caminho: string) => {
    lido.leituras.push(caminho);
    if (String(caminho).endsWith("atual.json")) return JSON.stringify({ versao: "abc123" });
    return JSON.stringify({
      escalas: {
        livre: { id: "livre", nome: "Livre", referencia: "r", licenca: "livre", itens: [{ id: "i", texto: "t", opcoes: [{ valor: 0, rotulo: "0" }] }], faixas: [] },
        protegida: { id: "protegida", nome: "P", referencia: "r", licenca: "protegida", faixas: [] },
        semItens: { id: "semItens", nome: "S", referencia: "r", licenca: "livre", faixas: [] },
      },
    });
  },
}));

import { escalasAplicaveis, obterEscala, _limparCacheEscalas } from "@/lib/escalas-servidor";

beforeEach(() => {
  lido.leituras = [];
  _limparCacheEscalas();
});

describe("escalas-servidor", () => {
  it("devolve só escalas livres e com itens", async () => {
    expect((await escalasAplicaveis()).map((e) => e.id)).toEqual(["livre"]);
  });

  it("obterEscala devolve a livre e nega protegida, sem itens e inexistente", async () => {
    expect((await obterEscala("livre"))?.id).toBe("livre");
    expect(await obterEscala("protegida")).toBeNull();
    expect(await obterEscala("semItens")).toBeNull();
    expect(await obterEscala("nao-existe")).toBeNull();
    expect(await obterEscala("__proto__")).toBeNull();
  });

  it("lê o pacote da versão apontada por atual.json uma única vez", async () => {
    await obterEscala("livre");
    await obterEscala("livre");
    expect(lido.leituras).toHaveLength(2);
    expect(lido.leituras[1]).toMatch(/abc123\.json$/);
  });
});
