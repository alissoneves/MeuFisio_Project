import { describe, expect, it } from "vitest";
import { MAX_EVOLUCOES, limparTextoIA, montarPromptHistorico } from "@/lib/ia/historico";

const evo = (n: number) => ({ data: `2026-11-${String(n).padStart(2, "0")}`, subjetivo: `S${n}`, objetivo: `O${n}`, avaliacao: `A${n}`, plano: `P${n}`, dor: n % 10 });

describe("montarPromptHistorico", () => {
  const base = {
    queixa: "Lombalgia | Hérnia L4-L5",
    evolucoes: [evo(1), evo(2)],
    avaliacoes: [{ escala: "Escala de dor", total: 7, maximo: 10, data: "2026-11-03" }],
  };

  it("resumo: pede um texto para passagem de caso e traz queixa, evoluções e escalas, sem nome do paciente", () => {
    const p = montarPromptHistorico("resumo", base);
    expect(p.sistema).toMatch(/resum/i);
    expect(p.sistema).toMatch(/"o paciente"/);
    expect(p.usuario).toContain("Lombalgia | Hérnia L4-L5");
    expect(p.usuario).toContain("S1");
    expect(p.usuario).toContain("Escala de dor: 7/10");
    expect(p.usuario).toContain("03/11/2026");
  });

  it("plano: pede objetivos e conduta como sugestão, e nunca para inventar achados", () => {
    const p = montarPromptHistorico("plano", base);
    expect(p.sistema).toMatch(/objetivos/i);
    expect(p.sistema).toMatch(/não invente/i);
    expect(p.sistema).not.toBe(montarPromptHistorico("resumo", base).sistema);
  });

  it("usa só as evoluções mais recentes, em ordem cronológica, e corta textos longos", () => {
    const muitas = Array.from({ length: MAX_EVOLUCOES + 5 }, (_, i) => evo(i + 1));
    const p = montarPromptHistorico("resumo", { ...base, evolucoes: muitas });
    expect(p.usuario).toContain(`S${MAX_EVOLUCOES + 5}`);
    expect(p.usuario).not.toContain("S1\n");
    const longa = { ...evo(1), subjetivo: "x".repeat(5000) };
    expect(montarPromptHistorico("resumo", { ...base, evolucoes: [longa] }).usuario.length).toBeLessThan(2500);
  });

  it("sem dado nenhum, o prompt diz isso em vez de ficar vazio", () => {
    const p = montarPromptHistorico("resumo", { queixa: null, evolucoes: [], avaliacoes: [] });
    expect(p.usuario).toMatch(/sem registros/i);
  });
});

describe("limparTextoIA", () => {
  it("tira espaços e limita o tamanho; vazio vira null", () => {
    expect(limparTextoIA("  Resumo.  ")).toBe("Resumo.");
    expect(limparTextoIA("   ")).toBeNull();
    expect(limparTextoIA("a".repeat(7000))!.length).toBeLessThanOrEqual(6000);
  });
});
