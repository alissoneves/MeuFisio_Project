import { describe, expect, it } from "vitest";
import { compilarBase } from "@/conteudo/compilar";
import { interpretarTexto } from "@/motor/texto";

/*
 * Regressões da revisão final da Fase 2 sobre o pacote REAL (conteudo/),
 * não a base de teste: roteamento do texto livre, negações e textos de conduta.
 */

const pacote = compilarBase("conteudo");
const ler = (t: string) => interpretarTexto(t, pacote);
const conduta = (dx: string, id: string) => pacote.diagnosticos[dx].conduta.find((c) => c.id === id)!.descricao;

describe("roteamento do texto livre (pacote real)", () => {
  it('a preposição "em" não abre esclerose múltipla', () => {
    for (const t of ["dor no ombro em repouso", "dor ao ficar em pé", "paciente com dor lombar em casa", "dor no joelho em escada"]) {
      expect(ler(t).diagnosticos, t).not.toContain("esclerose_multipla");
    }
    expect(ler("dor ao ficar em pé").caminho).not.toBe("avaliar");
    expect(ler("paciente com esclerose múltipla").diagnosticos).toEqual(["esclerose_multipla"]);
  });

  it("lesão aguda do LCA vai para o joelho, não para o pós-operatório", () => {
    for (const t of ["rompeu o LCA", "lesão do LCA jogando futebol"]) {
      const r = ler(t);
      expect(r.diagnosticos, t).not.toContain("pos_reconstrucao_lca");
      expect(r.regioes, t).toContain("joelho");
    }
    expect(ler("pós-operatório de reconstrução do LCA").diagnosticos).toContain("pos_reconstrucao_lca");
  });

  it("incontinência de urgência vai para bexiga hiperativa, não para a de esforço", () => {
    const r = ler("incontinência urinária de urgência");
    expect(r.diagnosticos).toContain("bexiga_hiperativa");
    expect(r.diagnosticos).not.toContain("incontinencia_esforco");
    expect(ler("perde urina ao tossir, incontinência urinária de esforço").diagnosticos).toContain("incontinencia_esforco");
  });

  it('"pós-operatório de ombro" não abre direto o reparo do manguito', () => {
    expect(ler("pós-operatório de ombro").caminho).not.toBe("avaliar");
  });
});

describe("negações não viram pré-respostas", () => {
  it("nega / sem / não antes do termo", () => {
    expect(ler("dor no ombro, nega trauma").preRespostas.inicio).toBeUndefined();
    expect(ler("dor lombar sem queda").preRespostas.inicio).toBeUndefined();
    expect(ler("dor no punho sem formigamento").preRespostas.local_queixa).toBeUndefined();
    expect(ler("dor no joelho, não trava").preRespostas.travamento).toBeUndefined();
  });

  it("o termo afirmativo continua pré-respondendo", () => {
    expect(ler("dor no ombro depois de queda").preRespostas.inicio).toBe("trauma");
    expect(ler("dor no punho com formigamento").preRespostas.local_queixa).toBe("formigamento_dedos");
  });

  it("verbos comuns não pré-respondem (cede, bebe, dormir)", () => {
    expect(ler("dor no joelho que cede com repouso").preRespostas.falseio).toBeUndefined();
    expect(ler("dor no punho quando bebe água").preRespostas.inicio).toBeUndefined();
    expect(ler("dor no ombro, dificuldade para dormir por ansiedade").preRespostas.dor_noturna).toBeUndefined();
  });
});

describe("textos que precisam bater com o artigo citado", () => {
  it("TC6M: faixas BODE dizem que são referência da DPOC", () => {
    for (const f of pacote.escalas.tc6m.faixas) expect(f.interpretacao).toMatch(/DPOC/);
  });

  it("dor pélvica miofascial: melhora só da função sexual, não da dor", () => {
    const t = conduta("dor_pelvica_miofascial", "intervencao_miofascial_pelvica");
    expect(t).not.toMatch(/melhoraram a dor/);
    expect(t).toMatch(/não houve diferença na dor/);
  });

  it("acromioclavicular e capsulite começam pela incerteza da evidência", () => {
    const ombro = pacote.regioes.ombro.condicoes;
    const ac = ombro.find((c) => c.id === "disfuncao_acromioclavicular")!.conduta[0].descricao;
    const caps = ombro.find((c) => c.id === "capsulite_adesiva")!.conduta[0].descricao;
    expect(ac).not.toMatch(/6 meses/);
    expect(ac).toMatch(/não mostrou que/);
    expect(caps).not.toMatch(/tolerância à dor/);
    expect(caps).toMatch(/infiltração de corticoide/);
  });
});

describe("ajustes pós-revisão final (pacote real)", () => {
  it('"Não sei" nos sinais de alerta pede atenção sem encaminhar, em todas as regiões', () => {
    const regioes = Object.values(pacote.regioes).filter((r) => r.perguntas.some((p) => p.id === "sinais_alarme"));
    expect(regioes.length).toBeGreaterThanOrEqual(10);
    for (const r of regioes) {
      const ns = r.perguntas.find((p) => p.id === "sinais_alarme")!.opcoes.find((o) => o.id === "nao_sei");
      expect(ns?.aviso, r.id).toBeDefined();
      expect(ns?.red_flag, r.id).toBeUndefined();
    }
  });

  it("quadril: criança com menos de 9 anos é sinal de alerta", () => {
    const op = pacote.regioes.quadril.perguntas.find((p) => p.id === "faixa_etaria")!.opcoes.find((o) => o.id === "menos_9");
    expect(op?.red_flag?.motivo).toMatch(/Perthes/);
  });

  it("UTI e lesão medular registram a soma da força, não um grau só", () => {
    for (const dx of ["paciente_uti", "lesao_medular"]) {
      const etapa = pacote.diagnosticos[dx].etapas.find((e) => e.id === "forca")!;
      expect(etapa.tipo, dx).toBe("medida");
    }
  });

  it("toda escala tem fonte_licenca", () => {
    for (const e of Object.values(pacote.escalas)) expect(e.fonte_licenca, e.id).toBeTruthy();
  });
});

describe("auditoria das condutas contra os resumos", () => {
  it("demência: sem afirmar redução da sobrecarga do cuidador (a revisão não achou evidência)", () => {
    const t = conduta("demencia", "exercicio_demencia");
    expect(t).not.toMatch(/sobrecarga do cuidador/);
    expect(t).toMatch(/cognição/);
  });

  it("reparo do manguito: o ganho de flexão com a mobilização precoce foi até 1 ano", () => {
    expect(conduta("pos_reparo_manguito", "mobilizacao_precoce_tardia")).toMatch(/1 ano/);
  });
});
