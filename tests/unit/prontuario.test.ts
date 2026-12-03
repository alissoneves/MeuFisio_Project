import { describe, expect, it } from "vitest";
import { errosPorCampo } from "@/lib/pacientes";
import {
  atendimentosSemEvolucao,
  esquemaAdendo,
  esquemaEvolucao,
  evolucaoAssinada,
  normalizarCondutas,
} from "@/lib/prontuario";

describe("normalizarCondutas", () => {
  it("aceita texto separado por vírgula ou lista, sem vazias nem repetidas (ignorando maiúsculas)", () => {
    expect(normalizarCondutas(" Cinesioterapia, TENS ,, cinesioterapia ")).toEqual(["Cinesioterapia", "TENS"]);
    expect(normalizarCondutas(["Mobilização", "mobilização", " "])).toEqual(["Mobilização"]);
  });

  it("limita a 20 condutas e a 40 caracteres cada", () => {
    const muitas = Array.from({ length: 25 }, (_, i) => `c${i}`);
    expect(normalizarCondutas(muitas)).toHaveLength(20);
    expect(normalizarCondutas("x".repeat(60))[0]).toHaveLength(40);
  });
});

describe("esquemaEvolucao", () => {
  const base = { subjetivo: "Dor lombar", objetivo: "", avaliacao: "", plano: "", dor: "", condutas: "TENS, Cinesioterapia" };

  it("dor vazia vira nulo, número vira número e as condutas viram lista", () => {
    const r = esquemaEvolucao().parse(base);
    expect(r.dor).toBeNull();
    expect(r.condutas).toEqual(["TENS", "Cinesioterapia"]);
    expect(esquemaEvolucao().parse({ ...base, dor: "7" }).dor).toBe(7);
    expect(esquemaEvolucao().parse({ ...base, dor: "0" }).dor).toBe(0);
  });

  it("recusa dor fora de 0 a 10 ou fracionada", () => {
    for (const dor of ["11", "-1", "2.5", "abc"]) {
      const r = esquemaEvolucao().safeParse({ ...base, dor });
      expect(r.success).toBe(false);
      if (!r.success) expect(errosPorCampo(r.error).dor).toBe("A dor vai de 0 a 10.");
    }
  });

  it("recusa texto acima de 4000 caracteres e campos ausentes viram vazio", () => {
    const r = esquemaEvolucao().safeParse({ ...base, plano: "a".repeat(4001) });
    expect(r.success).toBe(false);
    if (!r.success) expect(errosPorCampo(r.error).plano).toBe("Texto muito longo (máximo 4000 caracteres).");
    expect(esquemaEvolucao().parse({}).subjetivo).toBe("");
  });

  it("origem aceita só manual ou ia e o padrão é manual", () => {
    expect(esquemaEvolucao().parse(base).origem).toBe("manual");
    expect(esquemaEvolucao().parse({ ...base, origem: "ia" }).origem).toBe("ia");
    expect(esquemaEvolucao().parse({ ...base, origem: "outra" }).origem).toBe("manual");
  });
});

describe("esquemaAdendo", () => {
  it("exige texto de 1 a 2000 caracteres", () => {
    expect(esquemaAdendo().safeParse({ texto: "  " }).success).toBe(false);
    expect(esquemaAdendo().safeParse({ texto: "a".repeat(2001) }).success).toBe(false);
    expect(esquemaAdendo().parse({ texto: " Corrigindo a dor " }).texto).toBe("Corrigindo a dor");
  });
});

describe("evolucaoAssinada e pendências", () => {
  it("assinada é a que tem data de assinatura", () => {
    expect(evolucaoAssinada({ assinada_em: "2026-12-01T10:00:00Z" })).toBe(true);
    expect(evolucaoAssinada({ assinada_em: null })).toBe(false);
  });

  it("só atendimento realizado sem evolução assinada é pendência", () => {
    const lista = [
      { id: "a", status: "realizado" },
      { id: "b", status: "realizado" },
      { id: "c", status: "agendado" },
      { id: "d", status: "faltou" },
    ];
    expect(atendimentosSemEvolucao(lista, new Set(["b"]))).toEqual(["a"]);
  });
});
