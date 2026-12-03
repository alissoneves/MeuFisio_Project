import { describe, expect, it } from "vitest";
import { INTERVALOS_REENVIO, lembreteVencido, proximaData } from "@/lib/reenvios";

describe("reenvios", () => {
  it("os intervalos permitidos são 7, 14 e 30 dias", () => {
    expect([...INTERVALOS_REENVIO]).toEqual([7, 14, 30]);
  });
  it("proximaData soma o intervalo, inclusive na virada de mês e de ano", () => {
    expect(proximaData("2026-12-03", 14)).toBe("2026-12-17");
    expect(proximaData("2026-12-28", 7)).toBe("2027-01-04");
    expect(proximaData("2026-01-31", 30)).toBe("2026-03-02");
  });
  it("o lembrete vence no próprio dia e depois, não antes", () => {
    expect(lembreteVencido("2026-12-03", "2026-12-03")).toBe(true);
    expect(lembreteVencido("2026-12-01", "2026-12-03")).toBe(true);
    expect(lembreteVencido("2026-12-04", "2026-12-03")).toBe(false);
  });
});
