import { describe, expect, it } from "vitest";
import { SECOES, lerPedidoRelatorio, montarRelatorio, type EntradaRelatorio } from "@/lib/relatorio";

describe("lerPedidoRelatorio", () => {
  const base = { de: "2026-11-01", ate: "2026-11-30", secoes: ["avaliacoes", "dor"], resumo: " Melhorou ", proximos: "" };
  it("aceita um pedido válido e normaliza os textos", () => {
    const r = lerPedidoRelatorio(base);
    expect(r).toEqual({ ok: true, dados: { de: "2026-11-01", ate: "2026-11-30", secoes: ["avaliacoes", "dor"], resumo: "Melhorou", proximos: null } });
  });
  it.each([
    ["datas inválidas", { ...base, de: "2026-02-31" }],
    ["período invertido", { ...base, de: "2026-12-01", ate: "2026-11-01" }],
    ["período maior que um ano", { ...base, de: "2024-01-01", ate: "2026-11-30" }],
    ["seção desconhecida", { ...base, secoes: ["segredo"] }],
    ["nenhuma seção", { ...base, secoes: [] }],
    ["resumo longo demais", { ...base, resumo: "x".repeat(2001) }],
    ["próximos passos longos demais", { ...base, proximos: "x".repeat(1001) }],
  ])("recusa %s", (_n, pedido) => {
    expect(lerPedidoRelatorio(pedido).ok).toBe(false);
  });
  it("repete seção sem duplicar e expõe todas as seções conhecidas", () => {
    const r = lerPedidoRelatorio({ ...base, secoes: ["dor", "dor", "sessoes"] });
    expect(r.ok && r.dados.secoes).toEqual(["dor", "sessoes"]);
    expect(SECOES).toContain("identificacao");
  });
});

const entrada = (extra: Partial<EntradaRelatorio> = {}): EntradaRelatorio => ({
  org: { nome: "Fisio Domiciliar", crefito: "CREFITO-3/123456-F", telefone: "11987654321", cidade: "São Paulo" },
  paciente: { nome: "Lourdes Pereira", nascimento: "1950-05-10", queixa_principal: "Dor no joelho" },
  de: "2026-11-01",
  ate: "2026-11-30",
  hoje: "2026-12-01",
  secoes: ["identificacao", "avaliacoes", "dor", "adesao", "sessoes", "resumo", "proximos"],
  resumo: "Evoluiu bem.",
  proximos: "Manter exercícios.",
  nomesEscalas: { end_dor: "Escala de dor" },
  avaliacoes: [
    { id: "1", escala_id: "end_dor", total: 8, maximo: 10, faixa: null, origem: "profissional", criado_em: "2026-11-03T15:00:00Z" },
    { id: "2", escala_id: "end_dor", total: 3, maximo: 10, faixa: null, origem: "paciente", criado_em: "2026-11-25T15:00:00Z" },
    { id: "3", escala_id: "end_dor", total: 9, maximo: 10, faixa: null, origem: "profissional", criado_em: "2026-10-01T15:00:00Z" },
    { id: "4", escala_id: "berg", total: 40, maximo: 56, faixa: null, origem: "profissional", criado_em: "2026-11-10T15:00:00Z" },
  ],
  evolucoes: [
    { data: "2026-11-20", dor: 3 },
    { data: "2026-11-05", dor: 7 },
    { data: "2026-11-12", dor: null },
    { data: "2026-10-01", dor: 9 },
  ],
  programas: [
    {
      nome: "Fase 1",
      inicio: "2026-11-02", // segunda
      fim: null,
      dias_semana: [1],
      registros: [{ data: "2026-11-02" }, { data: "2026-11-09" }, { data: "2026-11-16" }],
    },
  ],
  atendimentosRealizados: 9,
  ...extra,
});

describe("montarRelatorio", () => {
  it("identificação traz idade, queixa, período e dados do consultório", () => {
    const r = montarRelatorio(entrada());
    expect(r.paciente).toEqual({ nome: "Lourdes Pereira", idade: 76, queixa: "Dor no joelho" });
    expect(r.periodo).toEqual({ de: "2026-11-01", ate: "2026-11-30" });
    expect(r.org.crefito).toBe("CREFITO-3/123456-F");
    expect(r.geradoEm).toBe("2026-12-01");
  });

  it("avaliações: inicial e atual dentro do período, com a variação; escala de uma só avaliação não tem variação", () => {
    const r = montarRelatorio(entrada());
    const dor = r.avaliacoes!.find((a) => a.nome === "Escala de dor")!;
    expect(dor.inicial).toMatchObject({ total: 8, maximo: 10, data: "2026-11-03" });
    expect(dor.atual).toMatchObject({ total: 3, data: "2026-11-25" });
    expect(dor.variacao).toBe(-5);
    const berg = r.avaliacoes!.find((a) => a.nome === "berg")!;
    expect(berg.variacao).toBeNull();
    expect(berg.quantidade).toBe(1);
  });

  it("dor: só evoluções do período com dor informada, em ordem cronológica", () => {
    expect(montarRelatorio(entrada()).dor).toEqual([
      { data: "2026-11-05", dor: 7 },
      { data: "2026-11-20", dor: 3 },
    ]);
  });

  it("adesão: dias prescritos no período (até hoje) com registro", () => {
    const [a] = montarRelatorio(entrada()).adesao!;
    // segundas de novembro a partir de 02: 2, 9, 16, 23, 30 → 5 prescritos, 3 feitos.
    expect(a).toEqual({ programa: "Fase 1", feitos: 3, prescritos: 5, percentual: 60 });
  });

  it("adesão não conta dias que ainda não chegaram", () => {
    const r = montarRelatorio(entrada({ hoje: "2026-11-10", ate: "2026-11-30" }));
    expect(r.adesao![0]).toMatchObject({ prescritos: 2, feitos: 2, percentual: 100 });
  });

  it("sessões, resumo e próximos passos vêm como informados", () => {
    const r = montarRelatorio(entrada());
    expect(r.sessoes).toBe(9);
    expect(r.resumo).toBe("Evoluiu bem.");
    expect(r.proximos).toBe("Manter exercícios.");
  });

  it("sem a seção de identificação, idade e queixa não saem (o nome identifica o relatório)", () => {
    const r = montarRelatorio(entrada({ secoes: ["sessoes"] }));
    expect(r.paciente).toEqual({ nome: "Lourdes Pereira", idade: null, queixa: null });
  });

  it("só inclui as seções pedidas", () => {
    const r = montarRelatorio(entrada({ secoes: ["sessoes"] }));
    expect(r.sessoes).toBe(9);
    expect(r.avaliacoes).toBeUndefined();
    expect(r.dor).toBeUndefined();
    expect(r.adesao).toBeUndefined();
    expect(r.resumo).toBeUndefined();
  });

  it("sem dados no período, as seções vêm vazias (não quebram)", () => {
    const r = montarRelatorio(entrada({ avaliacoes: [], evolucoes: [], programas: [], atendimentosRealizados: 0 }));
    expect(r.avaliacoes).toEqual([]);
    expect(r.dor).toEqual([]);
    expect(r.adesao).toEqual([]);
    expect(r.sessoes).toBe(0);
  });
});
