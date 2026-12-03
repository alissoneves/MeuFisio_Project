// @vitest-environment node
import { describe, it, expect } from "vitest";
import { lerBase, type BaseBruta } from "@/conteudo/validar";
import { compilarBase, compilarDados } from "@/conteudo/compilar";
import { hashItem } from "@/conteudo/hash";
import { normalizarTitulo, titulosIguais, lotes } from "@/conteudo/pmids";
import { montarPacote, type Analisado } from "@/conteudo/pacote";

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
        "pergunta:ombro.irradia",
        "condicao:ombro.tendinopatia_biceps",
        "condicao:ombro.slap",
        "conduta:ombro.tendinopatia_biceps.excentrico_biceps",
        "conduta:ombro.slap.estabilizacao_escapular",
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

  it("mesma condição/conduta em duas regiões não colide", () => {
    const b = structuredClone(lerBase(FIXTURE));
    const joelho = structuredClone(b.arquivos["investigar/ombro.yaml"]) as Any;
    joelho.id = "joelho";
    b.arquivos["investigar/joelho.yaml"] = joelho;
    const p = compilarDados(b);
    expect(p.hashes["conduta:ombro.slap.estabilizacao_escapular"]).toBeDefined();
    expect(p.hashes["conduta:joelho.slap.estabilizacao_escapular"]).toBeDefined();
  });

  it("compilar rejeita chave de hash duplicada citando a chave", () => {
    const b = structuredClone(lerBase(FIXTURE));
    const a: Analisado = {
      artigos: {}, testes: [], escalas: [], diagnosticos: [], glossario: [], casos: [],
      regioes: [
        { arquivo: "x.yaml", item: (b.arquivos["investigar/ombro.yaml"] as Any) },
        { arquivo: "y.yaml", item: (b.arquivos["investigar/ombro.yaml"] as Any) },
      ],
    };
    expect(() => montarPacote(a)).toThrow(/regiao:ombro/);
  });

  it("recusa compilar base inválida", () => {
    const b = structuredClone(lerBase(FIXTURE));
    (b.arquivos["testes/speed.yaml"] as Any).regiao = "regiao_fantasma";
    expect(() => compilarDados(b)).toThrow(/regiao_fantasma/);
  });
});

describe("pmids", () => {
  it("lotes divide em grupos de no máximo N", () => {
    expect(lotes([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
    expect(lotes([], 200)).toEqual([]);
    expect(lotes(Array.from({ length: 401 }, (_, i) => i), 200).map((l) => l.length)).toEqual([200, 200, 1]);
  });

  it("normaliza título sem pontuação/caixa/acentos", () => {
    expect(normalizarTitulo("  Gait Training: After Stroke -- A Review. ")).toBe(
      "gait training after stroke a review",
    );
    expect(titulosIguais("Gait training after stroke: a review", "GAIT TRAINING AFTER STROKE; A REVIEW.")).toBe(true);
    expect(titulosIguais("abc", "abd")).toBe(false);
  });
});
