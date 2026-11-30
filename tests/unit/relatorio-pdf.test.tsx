// @vitest-environment node
import { describe, expect, it } from "vitest";
import { dataBR, gerarPdfRelatorio } from "@/lib/pdf/Relatorio";
import type { Relatorio } from "@/lib/relatorio";

const completo: Relatorio = {
  org: { nome: "Fisio Domiciliar", crefito: "CREFITO-3/123456-F", telefone: "11987654321", cidade: "São Paulo" },
  paciente: { nome: "Lourdes Pereira", idade: 76, queixa: "Dor no joelho" },
  periodo: { de: "2026-11-01", ate: "2026-11-30" },
  geradoEm: "2026-12-01",
  avaliacoes: [{ nome: "Escala de dor", inicial: { data: "2026-11-03", total: 8, maximo: 10 }, atual: { data: "2026-11-25", total: 3, maximo: 10 }, variacao: -5, quantidade: 2 }],
  dor: [{ data: "2026-11-05", dor: 7 }, { data: "2026-11-20", dor: 3 }],
  adesao: [{ programa: "Fase 1", feitos: 3, prescritos: 5, percentual: 60 }],
  sessoes: 9,
  resumo: "Evoluiu bem, com acentuação e ç.",
  proximos: "Manter exercícios.",
};

describe("gerarPdfRelatorio", () => {
  it("gera um PDF de verdade com todas as seções", async () => {
    const pdf = await gerarPdfRelatorio(completo);
    expect(pdf.subarray(0, 5).toString("latin1")).toBe("%PDF-");
    expect(pdf.length).toBeGreaterThan(1500);
  });

  it("gera PDF também sem seções opcionais e com listas vazias", async () => {
    const pdf = await gerarPdfRelatorio({ org: completo.org, paciente: { nome: "A", idade: null, queixa: null }, periodo: completo.periodo, geradoEm: "2026-12-01", avaliacoes: [], dor: [], adesao: [] });
    expect(pdf.subarray(0, 5).toString("latin1")).toBe("%PDF-");
  });

  it("dataBR formata AAAA-MM-DD", () => {
    expect(dataBR("2026-11-05")).toBe("05/11/2026");
  });
});
