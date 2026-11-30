import { describe, expect, it } from "vitest";
import { enderecoCompleto, formatarTelefone, iniciais, urlRota, urlWhatsApp } from "@/lib/pacientes";

describe("formatarTelefone", () => {
  it("formata celular e fixo", () => {
    expect(formatarTelefone("5511987654321")).toBe("(11) 98765-4321");
    expect(formatarTelefone("551134567890")).toBe("(11) 3456-7890");
  });
  it("devolve vazio sem telefone ou fora do padrão", () => {
    expect(formatarTelefone(null)).toBe("");
    expect(formatarTelefone("123")).toBe("123");
  });
});

describe("urlWhatsApp", () => {
  it("abre a conversa pelo número com 55", () => {
    expect(urlWhatsApp("5511987654321")).toBe("https://wa.me/5511987654321");
  });
});

describe("enderecoCompleto e urlRota", () => {
  const p = { logradouro: "R. Itapura", numero: "412", complemento: "ap. 31", bairro: "Tatuapé", cidade: "São Paulo", uf: "SP" };

  it("junta logradouro, número, bairro, cidade e UF", () => {
    expect(enderecoCompleto(p)).toBe("R. Itapura, 412, Tatuapé, São Paulo - SP");
  });

  it("devolve null quando não há logradouro", () => {
    expect(enderecoCompleto({ ...p, logradouro: null })).toBeNull();
  });

  it("monta o link de rota do Google Maps com o endereço codificado", () => {
    expect(urlRota("R. Itapura, 412")).toBe(
      "https://www.google.com/maps/dir/?api=1&destination=R.%20Itapura%2C%20412",
    );
  });
});

describe("iniciais", () => {
  it("usa a primeira e a última palavra", () => {
    expect(iniciais("Lourdes Maria Pereira")).toBe("LP");
    expect(iniciais("Jorge")).toBe("J");
    expect(iniciais("  ana  ")).toBe("A");
  });
});
