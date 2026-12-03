// @vitest-environment node
import { describe, expect, it } from "vitest";
import type { PacoteConteudo } from "@/conteudo/schema";
import { filtrarGlossario, testesQueCasam } from "@/lib/busca";

const pacote = {
  glossario: [
    { id: "adm", termo: "ADM", sinonimos: ["amplitude de movimento"], definicao: "Amplitude." },
    { id: "edema", termo: "Edema", sinonimos: [], definicao: "Inchaço." },
    { id: "abducao", termo: "Abdução", sinonimos: [], definicao: "Afastar." },
  ],
  testes: {
    speed: { id: "speed", nome: "Teste de Speed", sinonimos: ["palm up"] },
    yergason: { id: "yergason", nome: "Yergason", sinonimos: [] },
  },
} as unknown as PacoteConteudo;

describe("filtrarGlossario", () => {
  it("casa termo e sinônimos sem acento nem caixa, em ordem alfabética", () => {
    expect(filtrarGlossario(pacote.glossario, "abducao").map((t) => t.id)).toEqual(["abducao"]);
    expect(filtrarGlossario(pacote.glossario, "AMPLITUDE").map((t) => t.id)).toEqual(["adm"]);
    expect(filtrarGlossario(pacote.glossario, "D").map((t) => t.id)).toEqual(["abducao", "adm", "edema"]);
  });
  it("texto vazio não lista nada", () => {
    expect(filtrarGlossario(pacote.glossario, "  ")).toEqual([]);
  });
});

describe("testesQueCasam", () => {
  it("ids dos testes cujo nome ou sinônimo contém o texto", () => {
    expect(testesQueCasam(pacote, "speed")).toEqual(["speed"]);
    expect(testesQueCasam(pacote, "Palm Up")).toEqual(["speed"]);
    expect(testesQueCasam(pacote, "yergáson")).toEqual(["yergason"]);
    expect(testesQueCasam(pacote, "x")).toEqual([]);
  });
});
