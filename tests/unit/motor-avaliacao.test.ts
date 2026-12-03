// @vitest-environment node
import { describe, expect, it } from "vitest";
import type { Diagnostico, Escala, PacoteConteudo } from "@/conteudo/schema";
import { calcularEscala } from "@/motor/escalas";
import { progressoAvaliacao, resumoAvaliacao, type EstadoAvaliacao } from "@/motor/avaliacao";

const opcoes = [0, 1, 2, 3, 4].map((valor) => ({ valor, rotulo: `v${valor}` }));
const escala: Escala = {
  id: "esc",
  nome: "Escala X",
  referencia: "ref",
  licenca: "livre",
  itens: ["a", "b", "c"].map((id) => ({ id, texto: id, opcoes })),
  faixas: [
    { min: 0, max: 5, nivel: "alto", interpretacao: "alto" },
    { min: 6, max: 9, nivel: "moderado", interpretacao: "moderado" },
    { min: 10, max: 12, nivel: "baixo", interpretacao: "baixo" },
  ],
};
const protegida: Escala = { id: "prot", nome: "Protegida", referencia: "ref", licenca: "protegida", faixas: escala.faixas };

const diag: Diagnostico = {
  id: "d",
  area: "ortopedia",
  nome: "D",
  sinonimos: [],
  seguranca: ["cuidado 1"],
  etapas: [
    { id: "e1", titulo: "Checklist", tipo: "checklist", itens: ["x", "y"] },
    { id: "e2", titulo: "Escala", tipo: "escala", escala: "esc" },
    { id: "e3", titulo: "Medida", tipo: "medida", medida: { rotulo: "ADM", unidade: "graus" } },
  ],
  objetivos: [{ fase: "f", texto: "t" }],
  conduta: [{ id: "c1", descricao: "desc", pmids: ["1", "999"] }],
};
const pacote = {
  versao: "t",
  artigos: { "1": { titulo: "T", ano: 2020, revista: "R" } },
  testes: {},
  escalas: { esc: escala, prot: protegida },
  regioes: {},
  diagnosticos: { d: diag },
  glossario: [],
  hashes: {},
} as PacoteConteudo;
const vazio: EstadoAvaliacao = { diagnosticoId: "d", etapas: {}, concluido: false };

describe("calcularEscala", () => {
  it("completa com faixa", () => {
    const r = calcularEscala(escala, { a: 4, b: 4, c: 3 });
    expect(r).toMatchObject({ total: 11, maximo: 12, respondidos: 3, completo: true });
    expect(r.faixa?.nivel).toBe("baixo");
  });
  it("incompleta sem faixa", () => {
    const r = calcularEscala(escala, { a: 4, b: 4 });
    expect(r.completo).toBe(false);
    expect(r.faixa).toBeNull();
    expect(r.total).toBe(8);
  });
  it("ignora valor fora das opções", () => {
    const r = calcularEscala(escala, { a: 7, b: 1, c: 1 });
    expect(r).toMatchObject({ total: 2, respondidos: 2, completo: false });
  });
  it("protegida zera", () => {
    expect(calcularEscala(protegida, { a: 1 })).toEqual({ total: 0, maximo: 0, respondidos: 0, completo: false, faixa: null });
  });
});

describe("progressoAvaliacao", () => {
  it("tudo pendente: primeira é atual", () => {
    const p = progressoAvaliacao(vazio, pacote);
    expect(p.etapas.map((e) => e.status)).toEqual(["atual", "pendente", "pendente"]);
    expect(p.atualId).toBe("e1");
  });
  it("feita/atual/pendente na ordem", () => {
    const p = progressoAvaliacao({ ...vazio, etapas: { e1: { checklist: { x: true, y: false } } } }, pacote);
    expect(p.etapas.map((e) => e.status)).toEqual(["feita", "atual", "pendente"]);
    expect(p.atualId).toBe("e2");
  });
  it("tudo feito: atualId null", () => {
    const p = progressoAvaliacao(
      { ...vazio, etapas: { e1: { checklist: { x: true } }, e2: { escala: { a: 1, b: 1, c: 1 } }, e3: { medida: 0 } } },
      pacote,
    );
    expect(p.etapas.every((e) => e.status === "feita")).toBe(true);
    expect(p.atualId).toBeNull();
  });
  it("escala incompleta e checklist sem marca não contam", () => {
    const p = progressoAvaliacao(
      { ...vazio, etapas: { e1: { checklist: { x: false } }, e2: { escala: { a: 1 } } } },
      pacote,
    );
    expect(p.etapas.map((e) => e.status)).toEqual(["atual", "pendente", "pendente"]);
  });
});

describe("resumoAvaliacao", () => {
  it("resume escalas, medidas, segurança e conduta com artigos", () => {
    const r = resumoAvaliacao({ ...vazio, etapas: { e2: { escala: { a: 4, b: 4, c: 3 } }, e3: { medida: 90 } } }, pacote);
    expect(r.escalas).toEqual([
      { escalaId: "esc", nome: "Escala X", total: 11, maximo: 12, completo: true, interpretacao: "baixo" },
    ]);
    expect(r.medidas).toEqual([{ rotulo: "ADM", valor: 90, unidade: "graus" }]);
    expect(r.seguranca).toEqual(["cuidado 1"]);
    expect(r.objetivos).toEqual(diag.objetivos);
    expect(r.conduta[0].artigos).toEqual([pacote.artigos["1"]]);
  });
  it("escala incompleta sem interpretação; medida vazia omitida", () => {
    const r = resumoAvaliacao({ ...vazio, etapas: { e2: { escala: { a: 1 } }, e3: { medida: null } } }, pacote);
    expect(r.escalas[0].interpretacao).toBeNull();
    expect(r.medidas).toEqual([]);
  });
});

describe("robustez", () => {
  it("omite conduta cujos PMIDs não resolvem", () => {
    const d: Diagnostico = {
      ...diag,
      conduta: [
        { id: "c1", descricao: "ok", pmids: ["1"] },
        { id: "c2", descricao: "sem fonte", pmids: ["998", "999"] },
        { id: "c3", descricao: "proto", pmids: ["constructor"] },
      ],
    };
    const pk = { ...pacote, diagnosticos: { d } } as PacoteConteudo;
    expect(resumoAvaliacao(vazio, pk).conduta.map((c) => c.id)).toEqual(["c1"]);
  });
  it("id herdado do protótipo é inexistente", () => {
    const e = { ...vazio, diagnosticoId: "constructor" };
    expect(() => progressoAvaliacao(e, pacote)).toThrow(/inexistente/);
    expect(() => resumoAvaliacao(e, pacote)).toThrow(/inexistente/);
  });
});

describe("escala protegida em etapa", () => {
  const d2: Diagnostico = { ...diag, etapas: [{ id: "p", titulo: "P", tipo: "escala", escala: "prot" }] };
  const pk = { ...pacote, diagnosticos: { d: d2 } } as PacoteConteudo;
  it("feita quando total digitado; resumo traz o total digitado sem interpretação", () => {
    expect(progressoAvaliacao(vazio, pk).etapas[0].status).toBe("atual");
    const e = { ...vazio, etapas: { p: { medida: 42 } } };
    expect(progressoAvaliacao(e, pk).etapas[0].status).toBe("feita");
    expect(resumoAvaliacao(e, pk).escalas[0]).toMatchObject({ escalaId: "prot", total: 42, maximo: 0, interpretacao: null });
  });
});
