import { describe, expect, it } from "vitest";
import { MAX_TRANSCRICAO, limiteAtingido, lerSaidaIA, montarPrompt } from "@/lib/ia/evolucao";

const valida = {
  subjetivo: "Refere dor lombar 6/10.",
  objetivo: "Flexão limitada.",
  avaliacao: "Melhora parcial.",
  plano: "Manter cinesioterapia.",
  dor: 6,
  condutas: ["Cinesioterapia"],
};

describe("montarPrompt", () => {
  it("leva a transcrição, a queixa e a última evolução", () => {
    const p = montarPrompt({ transcricao: "refere dor lombar", queixa: "Lombalgia crônica", ultimaEvolucao: "Dor 8/10" });
    expect(p.usuario).toContain("refere dor lombar");
    expect(p.usuario).toContain("Lombalgia crônica");
    expect(p.usuario).toContain("Dor 8/10");
  });

  it("trata o paciente por papel e manda não inventar dados", () => {
    const p = montarPrompt({ transcricao: "x" });
    expect(p.sistema).toMatch(/o paciente/i);
    expect(p.sistema).toMatch(/não invente/i);
    expect(p.sistema).toMatch(/JSON/);
  });

  it("corta a transcrição acima do limite", () => {
    const p = montarPrompt({ transcricao: "a".repeat(MAX_TRANSCRICAO + 500) });
    expect(p.usuario.length).toBeLessThan(MAX_TRANSCRICAO + 1000);
  });

  it("sem queixa nem última evolução não escreve esses blocos", () => {
    const p = montarPrompt({ transcricao: "x" });
    expect(p.usuario).not.toMatch(/Queixa/);
    expect(p.usuario).not.toMatch(/Última evolução/);
  });
});

describe("lerSaidaIA", () => {
  it("aceita JSON puro", () => {
    const r = lerSaidaIA(JSON.stringify(valida));
    expect(r).toEqual({ ok: true, dados: valida });
  });

  it("aceita JSON dentro de cerca de markdown", () => {
    const r = lerSaidaIA("```json\n" + JSON.stringify(valida) + "\n```");
    expect(r.ok).toBe(true);
  });

  it("dor nula é válida", () => {
    expect(lerSaidaIA(JSON.stringify({ ...valida, dor: null })).ok).toBe(true);
  });

  it("recusa dor 11, campo faltando, texto que não é JSON e texto gigante", () => {
    expect(lerSaidaIA(JSON.stringify({ ...valida, dor: 11 })).ok).toBe(false);
    const { plano: _plano, ...semPlano } = valida;
    expect(lerSaidaIA(JSON.stringify(semPlano)).ok).toBe(false);
    expect(lerSaidaIA("Claro! Aqui está sua evolução.").ok).toBe(false);
    expect(lerSaidaIA(JSON.stringify({ ...valida, plano: "a".repeat(4001) })).ok).toBe(false);
  });
});

describe("limiteAtingido", () => {
  it("atingido quando usados alcança o limite", () => {
    expect(limiteAtingido(100, 100)).toBe(true);
    expect(limiteAtingido(99, 100)).toBe(false);
    expect(limiteAtingido(0, 0)).toBe(true);
  });
});
