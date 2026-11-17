// @vitest-environment node
import { describe, it, expect } from "vitest";
import { lerBase, type BaseBruta } from "@/conteudo/validar";
import { compilarBase, compilarDados } from "@/conteudo/compilar";
import { hashItem } from "@/conteudo/hash";
import { normalizarTitulo, titulosIguais } from "@/conteudo/pmids";

const FIXTURE = "tests/fixtures/conteudo";
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;

describe("hashItem", () => {
  it("independe da ordem das chaves e muda com o conteúdo", () => {
    expect(hashItem({ a: 1, b: { c: 2, d: 3 } })).toBe(hashItem({ b: { d: 3, c: 2 }, a: 1 }));
    expect(hashItem({ a: 1 })).not.toBe(hashItem({ a: 2 }));
    expect(hashItem({ a: 1 })).toHaveLength(16);
  });
});

describe("compilarBase", () => {
  it("monta o pacote com as chaves de hashes esperadas", () => {
    const p = compilarBase(FIXTURE);
    expect(p.versao).toMatch(/^[0-9a-f]{12}$/);
    expect(Object.keys(p.regioes)).toEqual(["ombro"]);
    expect(Object.keys(p.testes).sort()).toEqual(["speed", "yergason"]);
    expect(Object.keys(p.escalas).sort()).toEqual(["berg", "oswestry"]);
    expect(p.glossario).toHaveLength(3);
    expect(Object.keys(p.hashes).sort()).toEqual(
      [
        "teste:speed",
        "teste:yergason",
        "escala:berg",
        "escala:oswestry",
        "regiao:ombro",
        "pergunta:ombro.local_dor",
        "pergunta:ombro.dor_noturna",
        "pergunta:ombro.estalo",
        "condicao:ombro.tendinopatia_biceps",
        "condicao:ombro.slap",
        "conduta:tendinopatia_biceps.excentrico_biceps",
        "conduta:slap.estabilizacao_escapular",
        "diagnostico:avc_subagudo",
        "conduta:avc_subagudo.treino_marcha",
        "termo:adm",
        "termo:slap",
        "termo:avc",
      ].sort(),
    );
  });

  it("versão é estável entre duas execuções", () => {
    expect(compilarBase(FIXTURE).versao).toBe(compilarBase(FIXTURE).versao);
  });

  it("mudar um texto muda a versão e só o hash daquele item", () => {
    const antes = compilarBase(FIXTURE);
    const b: BaseBruta = structuredClone(lerBase(FIXTURE));
    (b.arquivos["testes/speed.yaml"] as Any).como_fazer = "Texto novo.";
    const depois = compilarDados(b);
    expect(depois.versao).not.toBe(antes.versao);
    const mudaram = Object.keys(antes.hashes).filter((k) => antes.hashes[k] !== depois.hashes[k]);
    expect(mudaram).toEqual(["teste:speed"]);
  });

  it("mudar um peso também muda o hash do item", () => {
    const antes = compilarBase(FIXTURE);
    const b = structuredClone(lerBase(FIXTURE));
    (b.arquivos["testes/speed.yaml"] as Any).pesos.positivo.slap = 2;
    expect(compilarDados(b).hashes["teste:speed"]).not.toBe(antes.hashes["teste:speed"]);
  });

  it("recusa compilar base inválida", () => {
    const b = structuredClone(lerBase(FIXTURE));
    (b.arquivos["testes/speed.yaml"] as Any).regiao = "regiao_fantasma";
    expect(() => compilarDados(b)).toThrow(/regiao_fantasma/);
  });
});

describe("pmids", () => {
  it("normaliza título sem pontuação/caixa/acentos", () => {
    expect(normalizarTitulo("  Gait Training: After Stroke -- A Review. ")).toBe(
      "gait training after stroke a review",
    );
    expect(titulosIguais("Gait training after stroke: a review", "GAIT TRAINING AFTER STROKE; A REVIEW.")).toBe(true);
    expect(titulosIguais("abc", "abd")).toBe(false);
  });
});
