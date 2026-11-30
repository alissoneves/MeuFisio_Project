import { describe, expect, it } from "vitest";
import { normalizarTelefoneBR } from "@/lib/pacientes";

describe("normalizarTelefoneBR", () => {
  it.each([
    ["(11) 98765-4321", "5511987654321"],
    ["+55 11 98765-4321", "5511987654321"],
    ["11 3456-7890", "551134567890"],
    ["011 98765-4321", "5511987654321"],
    ["5511987654321", "5511987654321"],
  ])("normaliza %s", (entrada, esperado) => {
    expect(normalizarTelefoneBR(entrada)).toBe(esperado);
  });

  it.each([["98765-4321"], [""], ["00 98765-4321"], ["10 98765-4321"], ["11 08765-4321"], ["abc"]])(
    "recusa %j",
    (entrada) => {
      expect(normalizarTelefoneBR(entrada)).toBeNull();
    },
  );
});
