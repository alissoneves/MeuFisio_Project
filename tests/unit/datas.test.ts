import { describe, expect, it } from "vitest";
import { dataCurta, idadeEm } from "@/lib/datas";

describe("dataCurta", () => {
  it("formata dia da semana, dia e mês", () => {
    expect(dataCurta(new Date("2026-11-30T12:00:00Z"))).toBe("Segunda, 30 nov");
  });

  it("usa o fuso de São Paulo: 02:30 UTC de 1/12 ainda é 30/11", () => {
    expect(dataCurta(new Date("2026-12-01T02:30:00Z"))).toBe("Segunda, 30 nov");
  });
});

describe("idadeEm", () => {
  const hoje = new Date("2026-11-30T12:00:00Z");
  it("conta anos completos", () => {
    expect(idadeEm("1948-05-10", hoje)).toBe(78);
  });
  it("não conta o aniversário que ainda não chegou", () => {
    expect(idadeEm("1948-12-10", hoje)).toBe(77);
  });
});
