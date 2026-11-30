import { describe, expect, it } from "vitest";
import { expiraConfirmacao, gerarToken, hashToken } from "@/lib/links";

describe("gerarToken", () => {
  it("tem 32 bytes em base64url, sem preenchimento", () => {
    expect(gerarToken()).toMatch(/^[A-Za-z0-9_-]{43}$/);
  });

  it("não repete", () => {
    const tokens = new Set(Array.from({ length: 1000 }, () => gerarToken()));
    expect(tokens.size).toBe(1000);
  });
});

describe("hashToken", () => {
  it("é o SHA-256 em hexadecimal", () => {
    expect(hashToken("abc")).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
  });
});

describe("expiraConfirmacao", () => {
  it("expira 24 h depois do fim do atendimento", () => {
    expect(expiraConfirmacao(new Date("2026-12-01T12:30:00Z"), 50).toISOString()).toBe("2026-12-02T13:20:00.000Z");
  });
});
