import { describe, expect, it } from "vitest";
import type { Escala } from "@/conteudo/schema";
import { ESCALAS_PACIENTE, agruparPorEscala, pontuar, variacao } from "@/lib/avaliacoes";

const escala: Escala = {
  id: "teste",
  nome: "Teste",
  referencia: "x",
  licenca: "livre",
  itens: [
    { id: "a", texto: "A", opcoes: [{ valor: 0, rotulo: "0" }, { valor: 1, rotulo: "1" }, { valor: 2, rotulo: "2" }] },
    { id: "b", texto: "B", opcoes: [{ valor: 0, rotulo: "0" }, { valor: 3, rotulo: "3" }] },
  ],
  faixas: [
    { min: 0, max: 2, nivel: "baixo", interpretacao: "Leve" },
    { min: 3, max: 5, nivel: "alto", interpretacao: "Forte" },
  ],
};

describe("pontuar", () => {
  it("soma as respostas e devolve total, máximo e interpretação da faixa", () => {
    expect(pontuar(escala, { a: 2, b: 3 })).toEqual({ total: 5, maximo: 5, faixa: "Forte" });
    expect(pontuar(escala, { a: 1, b: 0 })).toEqual({ total: 1, maximo: 5, faixa: "Leve" });
  });

  it("recusa respostas incompletas, itens inexistentes e valores fora das opções", () => {
    expect(pontuar(escala, { a: 1 })).toBeNull();
    expect(pontuar(escala, { a: 1, b: 3, c: 1 })).toBeNull();
    expect(pontuar(escala, { a: 5, b: 3 })).toBeNull();
    expect(pontuar(escala, { a: 1.5, b: 3 })).toBeNull();
    expect(pontuar(escala, { a: "1", b: 3 } as unknown as Record<string, number>)).toBeNull();
  });

  it("escala protegida ou sem itens nunca pontua", () => {
    expect(pontuar({ ...escala, licenca: "protegida" }, { a: 1, b: 3 })).toBeNull();
    expect(pontuar({ ...escala, itens: undefined }, {})).toBeNull();
  });
});

describe("variacao", () => {
  it("devolve a diferença para a avaliação anterior e nada na primeira", () => {
    expect(variacao(6, 3)).toBe(3);
    expect(variacao(2, 7)).toBe(-5);
    expect(variacao(4, null)).toBeNull();
  });
});

describe("agruparPorEscala", () => {
  const linha = (id: string, escala_id: string, total: number, criado_em: string) => ({ id, escala_id, total, maximo: 10, faixa: null, origem: "profissional" as const, criado_em });
  it("agrupa por escala, em ordem cronológica, e calcula a variação de cada ponto", () => {
    const g = agruparPorEscala([
      linha("3", "end_dor", 2, "2026-12-03T12:00:00Z"),
      linha("1", "end_dor", 8, "2026-12-01T12:00:00Z"),
      linha("2", "berg", 40, "2026-12-02T12:00:00Z"),
    ]);
    expect(g.map((x) => x.escala_id).sort()).toEqual(["berg", "end_dor"]);
    const dor = g.find((x) => x.escala_id === "end_dor")!;
    expect(dor.pontos.map((p) => p.total)).toEqual([8, 2]);
    expect(dor.pontos.map((p) => p.variacao)).toEqual([null, -6]);
  });
});

describe("ESCALAS_PACIENTE", () => {
  it("só a END pode ser respondida pelo paciente", () => {
    expect(ESCALAS_PACIENTE).toEqual(["end_dor"]);
  });
});
