// @vitest-environment node
import { describe, expect, it } from "vitest";
import type { PacoteConteudo, Regiao } from "@/conteudo/schema";
import { interpretarTexto, normalizar } from "@/motor/texto";

function regiao(
  id: string,
  nome: string,
  palavras: string[],
  perguntas: Regiao["perguntas"] = [],
): Regiao {
  return { id, nome, lados: true, palavras_chave: palavras, perguntas, condicoes: [] };
}

const pacote = {
  versao: "t",
  artigos: {},
  testes: {},
  escalas: {},
  glossario: [],
  hashes: {},
  regioes: {
    ombro: regiao("ombro", "Ombro", ["manguito"], [
      {
        id: "local_dor",
        texto: "Onde?",
        porque: "x",
        mostrar_se: null,
        opcoes: [{ id: "anterior", rotulo: "Na frente", pesos: {} }],
        pre_resposta: [{ termos: ["na frente", "anterior"], opcao: "anterior" }],
      },
    ]),
    joelho: regiao("joelho", "Joelho", ["patela"]),
    lombar: regiao("lombar", "Lombar", ["lombalgia"]),
    toracica: regiao("toracica", "Torácica", ["dor torácica"]),
  },
  diagnosticos: {
    avc_subagudo: {
      id: "avc_subagudo",
      area: "neurologica",
      nome: "AVC — fase subaguda",
      sinonimos: ["AVC"],
      seguranca: [],
      etapas: [],
      objetivos: [],
      conduta: [],
    },
  },
} as unknown as PacoteConteudo;

describe("normalizar", () => {
  it("minúsculas, sem acentos, pontuação e espaços", () => {
    expect(normalizar("  Dor, no OMBRO!!  Ação—x ")).toBe("dor no ombro acao x");
  });
});

describe("interpretarTexto", () => {
  it("região + lado → investigar", () => {
    const r = interpretarTexto("Dor no OMBRO direito ao levantar o braço", pacote);
    expect(r.caminho).toBe("investigar");
    expect(r.regioes).toEqual(["ombro"]);
    expect(r.lado).toBe("direito");
  });
  it("diagnóstico → avaliar", () => {
    const r = interpretarTexto("paciente pós AVC", pacote);
    expect(r.caminho).toBe("avaliar");
    expect(r.diagnosticos).toEqual(["avc_subagudo"]);
    expect(r.regioes).toEqual([]);
  });
  it("costas → ambíguo", () => {
    const r = interpretarTexto("dor nas costas", pacote);
    expect(r.caminho).toBe("ambiguo");
    expect(r.regioes).toEqual(["toracica", "lombar"]);
  });
  it("perna só com ids existentes", () => {
    expect(interpretarTexto("dor na perna", pacote).regioes).toEqual(["joelho"]);
    const p = {
      ...pacote,
      regioes: {
        ...pacote.regioes,
        quadril: regiao("quadril", "Quadril", []),
        tornozelo_pe: regiao("tornozelo_pe", "Tornozelo e pé", []),
      },
    } as PacoteConteudo;
    const r = interpretarTexto("dor na perna", p);
    expect(r.caminho).toBe("ambiguo");
    expect(r.regioes).toEqual(["quadril", "joelho", "tornozelo_pe"]);
  });
  it("específico vence o genérico", () => {
    const p = {
      ...pacote,
      regioes: { ...pacote.regioes, quadril: regiao("quadril", "Quadril", []) },
    } as PacoteConteudo;
    const r = interpretarTexto("dor no joelho da perna direita", p);
    expect(r.caminho).toBe("investigar");
    expect(r.regioes).toEqual(["joelho"]);
    expect(r.lado).toBe("direito");
  });
  it("desconhecido", () => {
    const r = interpretarTexto("cansaço", pacote);
    expect(r).toMatchObject({
      caminho: "desconhecido",
      regioes: [],
      diagnosticos: [],
      lado: null,
      reconhecidos: [],
    });
  });
  it("pré-respostas por frase", () => {
    const r = interpretarTexto("dor no ombro na frente", pacote);
    expect(r.preRespostas).toEqual({ local_dor: "anterior" });
    expect(r.reconhecidos).toEqual(["ombro"]);
  });
  it("sem pré-respostas fora de investigar", () => {
    const r = interpretarTexto("ombro e joelho na frente", pacote);
    expect(r.caminho).toBe("ambiguo");
    expect(r.preRespostas).toEqual({});
  });
  it("reconhecidos lista todos os termos casados, em ordem", () => {
    expect(interpretarTexto("dor no ombro e manguito, patela", pacote).reconhecidos).toEqual([
      "ombro",
      "manguito",
      "patela",
    ]);
  });
  it("lado esquerdo isolado", () => {
    expect(interpretarTexto("ombro esquerdo", pacote).lado).toBe("esquerdo");
  });
  it("genéricos braco e pescoco, inclusive plural", () => {
    const p = {
      ...pacote,
      regioes: { ...pacote.regioes, cervical: regiao("cervical", "Cervical", []) },
    } as PacoteConteudo;
    const b = interpretarTexto("dor no braço", pacote);
    expect(b.caminho).toBe("investigar");
    expect(b.regioes).toEqual(["ombro"]);
    expect(interpretarTexto("dor nos braços", pacote).regioes).toEqual(["ombro"]);
    expect(interpretarTexto("dor nas pernas", pacote).regioes).toEqual(["joelho"]);
    const c = interpretarTexto("dor no pescoço", p);
    expect(c.caminho).toBe("investigar");
    expect(c.regioes).toEqual(["cervical"]);
  });
  it("genérico sem regiões-alvo no pacote → desconhecido", () => {
    const r = interpretarTexto("dor no pescoço", pacote);
    expect(r.caminho).toBe("desconhecido");
    expect(r.reconhecidos).toEqual([]);
  });
  it("frase de várias palavras e região + diagnóstico", () => {
    expect(interpretarTexto("DOR TORÁCICA", pacote).regioes).toEqual(["toracica"]);
    const r = interpretarTexto("AVC com dor no ombro", pacote);
    expect(r.caminho).toBe("ambiguo");
    expect(r.regioes).toEqual(["ombro"]);
    expect(r.diagnosticos).toEqual(["avc_subagudo"]);
  });
  it("palavra inteira apenas; reconhecidos em ordem e sem duplicatas", () => {
    expect(interpretarTexto("ombrologia", pacote).caminho).toBe("desconhecido");
    expect(interpretarTexto("patela e ombro e ombro", pacote).reconhecidos).toEqual([
      "patela",
      "ombro",
    ]);
  });
  it("lados conflitantes → null", () => {
    expect(interpretarTexto("ombro direito e esquerdo", pacote).lado).toBeNull();
  });
});
