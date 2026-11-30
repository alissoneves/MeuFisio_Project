import { describe, expect, it } from "vitest";
import { capitalizar, ehSegmento, rotulos, SEGMENTOS } from "@/lib/segmento";

describe("segmento", () => {
  it("lista os três segmentos na ordem do onboarding", () => {
    expect(SEGMENTOS).toEqual(["domiciliar", "clinica", "pilates"]);
  });

  it("chama de aluno e aula no Pilates", () => {
    expect(rotulos("pilates").pessoa.plural).toBe("alunos");
    expect(rotulos("pilates").unidade.singular).toBe("aula");
  });

  it("chama de visita no domiciliar e exige endereço", () => {
    expect(rotulos("domiciliar").unidade.plural).toBe("visitas");
    expect(rotulos("domiciliar").enderecoObrigatorio).toBe(true);
  });

  it("não exige endereço na clínica nem no Pilates", () => {
    expect(rotulos("clinica").enderecoObrigatorio).toBe(false);
    expect(rotulos("pilates").enderecoObrigatorio).toBe(false);
  });

  it("reconhece só segmentos válidos", () => {
    expect(ehSegmento("clinica")).toBe(true);
    expect(ehSegmento("academia")).toBe(false);
    expect(ehSegmento(undefined)).toBe(false);
  });

  it("capitaliza a primeira letra", () => {
    expect(capitalizar("alunos")).toBe("Alunos");
    expect(capitalizar("")).toBe("");
  });
});
