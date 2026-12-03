// @vitest-environment node
import { describe, it, expect } from "vitest";
import { lerBase, validarBase, validarDados, type BaseBruta } from "@/conteudo/validar";
import { avaliarCasoExemplo } from "@/motor/investigacao";

const FIXTURE = "tests/fixtures/conteudo";

function base(): BaseBruta {
  const b = lerBase(FIXTURE);
  return structuredClone(b);
}
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;

function errosCom(b: BaseBruta, id: string, opts = {}) {
  const { erros } = validarDados(b, opts);
  return { erros, culpados: erros.filter((e) => e.includes(id)) };
}

describe("validarBase", () => {
  it("fixture válida não gera erros", () => {
    expect(validarBase(FIXTURE, { avaliarCasoExemplo }).erros).toEqual([]);
  });

  it("base real (conteudo/) é válida", () => {
    expect(validarBase("conteudo", { avaliarCasoExemplo }).erros).toEqual([]);
  });

  it("caso de exemplo que não bate com o motor gera erro", () => {
    const b = base();
    (b.arquivos["casos-exemplo/ombro_biceps.yaml"] as Any).espera.primeira = "slap";
    const { erros } = validarDados(b, { avaliarCasoExemplo });
    expect(erros).toHaveLength(1);
    expect(erros[0]).toContain("casos-exemplo/ombro_biceps.yaml");
    expect(erros[0]).toContain("esperava slap");
  });

  it("nível esperado do caso de exemplo só aceita alta/media/baixa", () => {
    const b = base();
    (b.arquivos["casos-exemplo/ombro_biceps.yaml"] as Any).espera.nivel = "alto";
    const { erros } = validarDados(b);
    expect(erros).toHaveLength(1);
    expect(erros[0]).toContain("espera.nivel");
  });

  it("PMID inexistente", () => {
    const b = base();
    const ombro = b.arquivos["investigar/ombro.yaml"] as Any;
    ombro.condicoes[0].conduta[0].pmids = ["99999999"];
    const { erros, culpados } = errosCom(b, "99999999");
    expect(erros).toHaveLength(1);
    expect(culpados).toHaveLength(1);
  });

  it("teste referenciado que não existe", () => {
    const b = base();
    (b.arquivos["investigar/ombro.yaml"] as Any).condicoes[0].testes.push("teste_fantasma");
    const { erros, culpados } = errosCom(b, "teste_fantasma");
    expect(erros).toHaveLength(1);
    expect(culpados).toHaveLength(1);
  });

  it("condição sem conduta", () => {
    const b = base();
    (b.arquivos["investigar/ombro.yaml"] as Any).condicoes[1].conduta = [];
    const { erros, culpados } = errosCom(b, "slap");
    expect(erros).toHaveLength(1);
    expect(culpados).toHaveLength(1);
  });

  it("condição sem teste", () => {
    const b = base();
    (b.arquivos["investigar/ombro.yaml"] as Any).condicoes[1].testes = [];
    const { erros, culpados } = errosCom(b, "slap");
    expect(erros).toHaveLength(1);
    expect(culpados).toHaveLength(1);
  });

  it("conduta sem PMID", () => {
    const b = base();
    (b.arquivos["investigar/ombro.yaml"] as Any).condicoes[1].conduta[0].pmids = [];
    const { erros, culpados } = errosCom(b, "estabilizacao_escapular");
    expect(erros).toHaveLength(1);
    expect(culpados).toHaveLength(1);
  });

  it("escala protegida com itens", () => {
    const b = base();
    (b.arquivos["escalas/oswestry.yaml"] as Any).itens = (
      b.arquivos["escalas/berg.yaml"] as Any
    ).itens;
    const { erros, culpados } = errosCom(b, "oswestry");
    expect(erros.filter((e) => !e.includes("oswestry"))).toEqual([]);
    expect(culpados).toHaveLength(1);
  });

  it("escala livre sem itens ou sem fonte_licenca", () => {
    const b = base();
    delete (b.arquivos["escalas/berg.yaml"] as Any).fonte_licenca;
    expect(errosCom(b, "berg").culpados).toHaveLength(1);
    const c = base();
    delete (c.arquivos["escalas/berg.yaml"] as Any).itens;
    // diagnóstico não depende de itens; faixas sem total máximo ainda devem ser contíguas
    expect(errosCom(c, "berg").culpados).toHaveLength(1);
  });

  it("escala protegida também exige fonte_licenca (quem detém os direitos)", () => {
    const b = base();
    delete (b.arquivos["escalas/oswestry.yaml"] as Any).fonte_licenca;
    expect(errosCom(b, "oswestry").culpados).toHaveLength(1);
  });

  it("faixas com buraco", () => {
    const b = base();
    (b.arquivos["escalas/berg.yaml"] as Any).faixas[1].min = 5; // 0-3, 5-6, 7-8
    const { erros, culpados } = errosCom(b, "berg");
    expect(erros).toHaveLength(1);
    expect(culpados).toHaveLength(1);
  });

  it("faixas que não chegam ao total máximo", () => {
    const b = base();
    (b.arquivos["escalas/berg.yaml"] as Any).faixas[2].max = 7; // total é 8
    expect(errosCom(b, "berg").culpados).toHaveLength(1);
  });

  it("pergunta com mostrar_se impossível", () => {
    const b = base();
    (b.arquivos["investigar/ombro.yaml"] as Any).perguntas[1].mostrar_se = {
      resposta: { pergunta: "local_dor", em: ["opcao_que_nao_existe"] },
    };
    const { erros, culpados } = errosCom(b, "dor_noturna");
    expect(erros.filter((e) => e.includes("estalo"))).toHaveLength(0);
    expect(culpados).toHaveLength(1);
    expect(erros).toHaveLength(1);
  });

  it("pergunta que depende só de resposta contraditória é inalcançável", () => {
    const b = base();
    (b.arquivos["investigar/ombro.yaml"] as Any).perguntas[1].mostrar_se = {
      todas: [
        { resposta: { pergunta: "local_dor", em: ["anterior"] } },
        { resposta: { pergunta: "local_dor", em: ["lateral"] } },
      ],
    };
    expect(errosCom(b, "dor_noturna").culpados).toHaveLength(1);
  });

  it("mostrar_se referindo pergunta posterior é inalcançável", () => {
    const b = base();
    (b.arquivos["investigar/ombro.yaml"] as Any).perguntas[0].mostrar_se = {
      resposta: { pergunta: "estalo", em: ["sim"] },
    };
    expect(errosCom(b, "local_dor").culpados.length).toBeGreaterThanOrEqual(1);
  });

  it("mostrar_se referindo pergunta desconhecida", () => {
    const b = base();
    (b.arquivos["investigar/ombro.yaml"] as Any).perguntas[1].mostrar_se = {
      resposta: { pergunta: "pergunta_fantasma", em: ["x"] },
    };
    const { erros, culpados } = errosCom(b, "pergunta_fantasma");
    expect(erros).toHaveLength(1);
    expect(culpados).toHaveLength(1);
  });

  it("ID duplicado", () => {
    const b = base();
    b.arquivos["testes/speed_copia.yaml"] = structuredClone(b.arquivos["testes/speed.yaml"]);
    const { erros, culpados } = errosCom(b, "speed");
    expect(erros).toHaveLength(1);
    expect(culpados).toHaveLength(1);
  });

  it("peso citando condição inexistente", () => {
    const b = base();
    (b.arquivos["testes/speed.yaml"] as Any).pesos.positivo.condicao_fantasma = 1;
    const { erros, culpados } = errosCom(b, "condicao_fantasma");
    expect(erros).toHaveLength(1);
    expect(culpados).toHaveLength(1);
  });

  it("etapa citando escala inexistente", () => {
    const b = base();
    (b.arquivos["avaliar/neurologica/avc_subagudo.yaml"] as Any).etapas[1].escala = "escala_fantasma";
    const { erros, culpados } = errosCom(b, "escala_fantasma");
    expect(erros).toHaveLength(1);
    expect(culpados).toHaveLength(1);
  });

  it("erro de schema cita arquivo e ID", () => {
    const b = base();
    (b.arquivos["testes/speed.yaml"] as Any).pesos.positivo.slap = 9;
    const { erros } = validarDados(b);
    expect(erros).toHaveLength(1);
    expect(erros[0]).toContain("testes/speed.yaml");
    expect(erros[0]).toContain("speed");
  });

  it("casos-exemplo usa a função injetada quando presente", () => {
    const b = base();
    const sem = validarDados(b);
    expect(sem.erros).toEqual([]);
    const { erros } = validarDados(b, {
      avaliarCasoExemplo: () => "esperava slap, obteve tendinopatia_biceps",
    });
    expect(erros).toHaveLength(1);
    expect(erros[0]).toContain("casos-exemplo/ombro_biceps.yaml");
    const ok = validarDados(b, { avaliarCasoExemplo: () => null });
    expect(ok.erros).toEqual([]);
  });
});
