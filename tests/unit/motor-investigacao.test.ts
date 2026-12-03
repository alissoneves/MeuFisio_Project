// @vitest-environment node
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { parse } from "yaml";
import { compilarBase } from "@/conteudo/compilar";
import { CasoExemploSchema, type Expressao } from "@/conteudo/schema";
import { avaliarExpressao } from "@/motor/expressao";
import {
  avaliarCasoExemplo,
  classificar,
  limparOrfaos,
  pontuar,
  proximoPasso,
  respostasEfetivas,
  resultadoInvestigacao,
  type EstadoInvestigacao,
  type ResultadoTeste,
} from "@/motor/investigacao";

const FIXTURE = "tests/fixtures/conteudo";
const pacote = compilarBase(FIXTURE);
const ombro = pacote.regioes.ombro;
const caso = CasoExemploSchema.parse(
  parse(readFileSync(`${FIXTURE}/casos-exemplo/ombro_biceps.yaml`, "utf8")),
);

function estado(parcial: Partial<EstadoInvestigacao> = {}): EstadoInvestigacao {
  return {
    regiaoId: "ombro",
    lado: "direito",
    respostas: {},
    testes: {},
    alertasVistos: [],
    encerrado: false,
    ...parcial,
  };
}

describe("avaliarExpressao", () => {
  const anterior: Expressao = { resposta: { pergunta: "local_dor", em: ["anterior", "lateral"] } };
  const noturna: Expressao = { resposta: { pergunta: "dor_noturna", em: ["sim"] } };

  it("null é sempre verdadeiro", () => {
    expect(avaliarExpressao(null, {})).toBe(true);
  });

  it("resposta: verdadeira só se a opção respondida está em `em`", () => {
    expect(avaliarExpressao(anterior, { local_dor: "anterior" })).toBe(true);
    expect(avaliarExpressao(anterior, { local_dor: "nao_sei" })).toBe(false);
    expect(avaliarExpressao(anterior, {})).toBe(false);
  });

  it("todas / alguma / nao", () => {
    const r = { local_dor: "lateral", dor_noturna: "nao" };
    expect(avaliarExpressao({ todas: [anterior, noturna] }, r)).toBe(false);
    expect(avaliarExpressao({ todas: [anterior, { nao: noturna }] }, r)).toBe(true);
    expect(avaliarExpressao({ alguma: [anterior, noturna] }, r)).toBe(true);
    expect(avaliarExpressao({ alguma: [noturna] }, r)).toBe(false);
    expect(avaliarExpressao({ nao: anterior }, r)).toBe(false);
    expect(avaliarExpressao({ todas: [] }, r)).toBe(true);
    expect(avaliarExpressao({ alguma: [] }, r)).toBe(false);
  });
});

describe("pontuar e classificar", () => {
  it("soma pesos das respostas e dos testes realizados; sem pontos = 0", () => {
    expect(pontuar(estado(), pacote)).toEqual({ tendinopatia_biceps: 0, slap: 0 });
    const p = pontuar(
      estado({ respostas: { local_dor: "anterior" }, testes: { speed: "positivo", yergason: "negativo" } }),
      pacote,
    );
    expect(p).toEqual({ tendinopatia_biceps: 2 + 3 - 1, slap: 1 });
    const nr = pontuar(estado({ testes: { speed: "nao_realizado" } }), pacote);
    expect(nr).toEqual({ tendinopatia_biceps: 0, slap: 0 });
  });

  it("classifica por limiares relativos ao máximo e desempata pela ordem do YAML", () => {
    expect(classificar({ tendinopatia_biceps: 4, slap: 3 }, ombro).map((h) => h.nivel)).toEqual(["alta", "alta"]);
    expect(classificar({ tendinopatia_biceps: 2, slap: 5 }, ombro)).toEqual([
      { condicaoId: "slap", nome: "Lesão SLAP", nivel: "alta", pontos: 5 },
      { condicaoId: "tendinopatia_biceps", nome: "Tendinopatia da cabeça longa do bíceps", nivel: "media", pontos: 2 },
    ]);
    expect(classificar({ tendinopatia_biceps: 5, slap: 1 }, ombro)[1].nivel).toBe("baixa");
    expect(classificar({ tendinopatia_biceps: 3, slap: 3 }, ombro).map((h) => h.condicaoId)).toEqual([
      "tendinopatia_biceps",
      "slap",
    ]);
    expect(classificar({ tendinopatia_biceps: 0, slap: -2 }, ombro).map((h) => h.nivel)).toEqual(["baixa", "baixa"]);
  });

  it("retorna no máximo 5 hipóteses", () => {
    const muitas = {
      ...ombro,
      condicoes: Array.from({ length: 7 }, (_, i) => ({ ...ombro.condicoes[0], id: `c${i}`, nome: `C${i}` })),
    };
    const pontos = Object.fromEntries(muitas.condicoes.map((c, i) => [c.id, i]));
    const h = classificar(pontos, muitas);
    expect(h).toHaveLength(5);
    expect(h[0].condicaoId).toBe("c6");
  });
});

describe("proximoPasso", () => {
  it("começa pela primeira pergunta e pula perguntas com mostrar_se falso", () => {
    const p0 = proximoPasso(estado(), pacote);
    expect(p0.tipo === "pergunta" && p0.pergunta.id).toBe("local_dor");
    // nao_sei: dor_noturna e estalo ficam ocultas
    const p1 = proximoPasso(estado({ respostas: { local_dor: "nao_sei" } }), pacote);
    expect(p1.tipo === "pergunta" && p1.pergunta.id).toBe("irradia");
    // anterior: dor_noturna aparece; estalo exige lateral
    const p2 = proximoPasso(estado({ respostas: { local_dor: "anterior", dor_noturna: "sim" } }), pacote);
    expect(p2.tipo === "pergunta" && p2.pergunta.id).toBe("irradia");
  });

  it("red flag gera alerta; depois de visto segue para a próxima pergunta", () => {
    const e = estado({ respostas: { local_dor: "trauma_deformidade" } });
    expect(proximoPasso(e, pacote)).toEqual({
      tipo: "alerta",
      alerta: {
        chave: "local_dor.trauma_deformidade",
        motivo: "Possível fratura ou luxação",
        orientacao: "Encaminhar para avaliação médica",
      },
    });
    const visto = { ...e, alertasVistos: ["local_dor.trauma_deformidade"] };
    const p = proximoPasso(visto, pacote);
    expect(p.tipo === "pergunta" && p.pergunta.id).toBe("irradia");
  });

  it("alerta não visto vem antes até de um estado encerrado", () => {
    const e = estado({ respostas: { local_dor: "trauma_deformidade" }, encerrado: true });
    expect(proximoPasso(e, pacote).tipo).toBe("alerta");
    expect(proximoPasso({ ...e, alertasVistos: ["local_dor.trauma_deformidade"] }, pacote)).toEqual({
      tipo: "resultado",
    });
  });

  it("oferece testes das condições alta/media sem repetir nem reoferecer os já registrados", () => {
    const e = estado({ respostas: { local_dor: "lateral", dor_noturna: "sim", estalo: "sim", irradia: "nao" } });
    // slap 4 (alta), tendinopatia 0 → testes de slap: speed
    const p = proximoPasso(e, pacote);
    expect(p.tipo === "testes" && p.testes.map((t) => t.id)).toEqual(["speed"]);
    const depois = proximoPasso({ ...e, testes: { speed: "nao_realizado" } }, pacote);
    expect(depois).toEqual({ tipo: "resultado" });
  });

  it("encerrado pula perguntas e testes", () => {
    expect(proximoPasso(estado({ encerrado: true }), pacote)).toEqual({ tipo: "resultado" });
  });

  it("caminho completo do caso de exemplo chega à primeira hipótese e nível esperados", () => {
    let e = estado({ regiaoId: caso.regiao });
    const passos: string[] = [];
    for (let i = 0; i < 20; i++) {
      const passo = proximoPasso(e, pacote);
      passos.push(passo.tipo);
      if (passo.tipo === "resultado") break;
      if (passo.tipo === "pergunta") {
        const r = caso.respostas[passo.pergunta.id];
        expect(r, `caso sem resposta para ${passo.pergunta.id}`).toBeDefined();
        e = { ...e, respostas: { ...e.respostas, [passo.pergunta.id]: r } };
      } else if (passo.tipo === "testes") {
        const novos: Record<string, ResultadoTeste> = {};
        for (const t of passo.testes) novos[t.id] = caso.testes[t.id] ?? "nao_realizado";
        e = { ...e, testes: { ...e.testes, ...novos } };
      } else throw new Error("alerta inesperado");
    }
    expect(passos).toEqual(["pergunta", "pergunta", "pergunta", "testes", "resultado"]);
    const r = resultadoInvestigacao(e, pacote);
    expect(r.hipoteses[0].condicaoId).toBe(caso.espera.primeira);
    expect(r.hipoteses[0].nivel).toBe(caso.espera.nivel);
    expect(avaliarCasoExemplo(caso, pacote)).toBeNull();
  });
});

describe("resultadoInvestigacao", () => {
  it("conduta das condições alta, com artigos resolvidos", () => {
    const r = resultadoInvestigacao(
      estado({ respostas: { local_dor: "anterior" }, testes: { speed: "positivo" }, encerrado: true }),
      pacote,
    );
    expect(r.encaminhar).toBe(false);
    expect(r.dadosInsuficientes).toBe(false);
    expect(r.alertas).toEqual([]);
    expect(r.conduta).toEqual([
      {
        condicaoId: "tendinopatia_biceps",
        itens: [
          {
            id: "excentrico_biceps",
            descricao: "Exercício excêntrico progressivo.",
            pmids: ["11111111"],
            artigos: [pacote.artigos["11111111"]],
          },
        ],
      },
    ]);
  });

  it("com alerta: encaminhar=true e conduta vazia", () => {
    const r = resultadoInvestigacao(
      estado({
        respostas: { local_dor: "trauma_deformidade" },
        testes: { speed: "positivo" },
        alertasVistos: ["local_dor.trauma_deformidade"],
        encerrado: true,
      }),
      pacote,
    );
    expect(r.encaminhar).toBe(true);
    expect(r.conduta).toEqual([]);
    expect(r.alertas.map((a) => a.chave)).toEqual(["local_dor.trauma_deformidade"]);
  });

  it("todas as respostas nao_sei → todas baixa, dados insuficientes, mas ainda oferece testes", () => {
    const e = estado({ respostas: { local_dor: "nao_sei", irradia: "nao_sei" } });
    const r = resultadoInvestigacao(e, pacote);
    expect(r.hipoteses.map((h) => h.nivel)).toEqual(["baixa", "baixa"]);
    expect(r.dadosInsuficientes).toBe(true);
    expect(r.conduta).toEqual([]);
    const p = proximoPasso(e, pacote);
    // sem alta/media: testes das condições na ordem do YAML, sem repetição
    expect(p.tipo === "testes" && p.testes.map((t) => t.id)).toEqual(["speed", "yergason"]);
    const tudo = proximoPasso({ ...e, testes: { speed: "nao_realizado", yergason: "nao_realizado" } }, pacote);
    expect(tudo).toEqual({ tipo: "resultado" });
  });

  it("oferece no máximo 3 testes", () => {
    const testes = ["t_a", "t_b", "t_c", "t_d"];
    const p2 = structuredClone(pacote);
    for (const id of testes) p2.testes[id] = { ...pacote.testes.speed, id, nome: id };
    p2.regioes.ombro.condicoes[1].testes = testes;
    const p = proximoPasso(estado({ respostas: { local_dor: "nao_sei", irradia: "nao" } }), p2);
    expect(p.tipo === "testes" && p.testes.map((t) => t.id)).toEqual(["speed", "yergason", "t_a"]);
  });
});

describe("respostas de perguntas ocultas (R11)", () => {
  const completo = { local_dor: "lateral", dor_noturna: "sim", estalo: "sim", irradia: "nao" };

  it("respostasEfetivas mantém só respostas de perguntas visíveis, na ordem do YAML", () => {
    expect(respostasEfetivas(ombro, completo)).toEqual(completo);
    // anterior: estalo (exige lateral) fica oculta
    expect(respostasEfetivas(ombro, { ...completo, local_dor: "anterior" })).toEqual({
      local_dor: "anterior",
      dor_noturna: "sim",
      irradia: "nao",
    });
    // nao_sei: dor_noturna some, e estalo também (cadeia)
    expect(respostasEfetivas(ombro, { ...completo, local_dor: "nao_sei" })).toEqual({
      local_dor: "nao_sei",
      irradia: "nao",
    });
  });

  it("mudar uma resposta anterior que oculta uma pergunta tira os pontos dela", () => {
    expect(pontuar(estado({ respostas: completo }), pacote).slap).toBe(1 + 1 + 2);
    expect(pontuar(estado({ respostas: { ...completo, local_dor: "nao_sei" } }), pacote).slap).toBe(0);
    expect(pontuar(estado({ respostas: { ...completo, local_dor: "anterior" } }), pacote)).toEqual({
      tendinopatia_biceps: 2,
      slap: 1,
    });
  });

  it("red flag em pergunta agora oculta não gera alerta", () => {
    const p2 = structuredClone(pacote);
    p2.regioes.ombro.perguntas[1].opcoes[0].red_flag = { motivo: "Dor noturna intensa", orientacao: "Investigar" };
    const visivel = estado({ respostas: { local_dor: "anterior", dor_noturna: "sim" } });
    expect(proximoPasso(visivel, p2).tipo).toBe("alerta");
    expect(resultadoInvestigacao(visivel, p2).alertas.map((a) => a.chave)).toEqual(["dor_noturna.sim"]);

    const oculta = estado({ respostas: { local_dor: "nao_sei", dor_noturna: "sim" } });
    const passo = proximoPasso(oculta, p2);
    expect(passo.tipo === "pergunta" && passo.pergunta.id).toBe("irradia");
    const r = resultadoInvestigacao({ ...oculta, encerrado: true }, p2);
    expect(r.alertas).toEqual([]);
    expect(r.encaminhar).toBe(false);
  });

  it("a resposta oculta continua no estado e volta a valer ao reverter a resposta anterior", () => {
    const e = estado({ respostas: { ...completo, local_dor: "nao_sei" } });
    expect(limparOrfaos(e, pacote)).toEqual({ estado: e, removidos: 0 });
    expect(e.respostas.estalo).toBe("sim");
    // pergunta oculta respondida não volta a ser perguntada; revertendo, não é perguntada de novo
    const revertido = { ...e, respostas: { ...e.respostas, local_dor: "lateral" } };
    expect(proximoPasso(revertido, pacote).tipo).not.toBe("pergunta");
    expect(pontuar(revertido, pacote).slap).toBe(4);
  });
});

describe("limparOrfaos", () => {
  it("remove respostas e testes que não existem mais e conta", () => {
    const e = estado({
      respostas: { local_dor: "anterior", pergunta_removida: "x" },
      testes: { speed: "positivo" },
    });
    const { estado: limpo, removidos } = limparOrfaos(e, pacote);
    expect(removidos).toBe(1);
    expect(limpo.respostas).toEqual({ local_dor: "anterior" });
    expect(e.respostas).toHaveProperty("pergunta_removida"); // não muta a entrada

    const outro = limparOrfaos(
      estado({ respostas: { local_dor: "opcao_removida" }, testes: { teste_removido: "positivo", speed: "negativo" } }),
      pacote,
    );
    expect(outro.removidos).toBe(2);
    expect(outro.estado.respostas).toEqual({});
    expect(outro.estado.testes).toEqual({ speed: "negativo" });
  });
});

describe("avaliarCasoExemplo", () => {
  it("devolve mensagem quando a primeira hipótese ou o nível não batem", () => {
    expect(avaliarCasoExemplo({ ...caso, espera: { primeira: "slap", nivel: "alta" } }, pacote)).toContain("slap");
    expect(
      avaliarCasoExemplo({ ...caso, espera: { primeira: "tendinopatia_biceps", nivel: "media" } }, pacote),
    ).toContain("media");
    expect(avaliarCasoExemplo({ ...caso, respostas: { ...caso.respostas, sumida: "x" } }, pacote)).toContain(
      "sumida",
    );
  });
});

describe("determinismo e formato", () => {
  const e = estado({ respostas: { local_dor: "lateral", dor_noturna: "sim" }, testes: { speed: "positivo" } });

  it("mesmas entradas → resultados idênticos", () => {
    expect(resultadoInvestigacao(e, pacote)).toEqual(resultadoInvestigacao(structuredClone(e), pacote));
    expect(proximoPasso(e, pacote)).toEqual(proximoPasso(structuredClone(e), pacote));
    expect(pontuar(e, pacote)).toEqual(pontuar(e, pacote));
  });

  it("nenhuma saída contém %", () => {
    const saidas = [
      resultadoInvestigacao(e, pacote),
      resultadoInvestigacao({ ...e, encerrado: true }, pacote),
      proximoPasso(e, pacote),
      classificar(pontuar(e, pacote), ombro),
    ];
    for (const s of saidas) expect(JSON.stringify(s)).not.toContain("%");
  });
});

describe("ajustes pós-revisão final", () => {
  /** Responde a primeira opção sem red flag de cada pergunta até não haver mais perguntas. */
  function responderTudo(e: EstadoInvestigacao, p: typeof pacote): EstadoInvestigacao {
    for (let i = 0; i < 20; i++) {
      const passo = proximoPasso(e, p);
      if (passo.tipo === "alerta") e = { ...e, alertasVistos: [...e.alertasVistos, passo.alerta.chave] };
      else if (passo.tipo === "pergunta") {
        const op = passo.pergunta.opcoes.find((o) => !o.red_flag)!;
        e = { ...e, respostas: { ...e.respostas, [passo.pergunta.id]: op.id } };
      } else return e;
    }
    throw new Error("não terminou");
  }

  it("com sinal de alerta, não sugere testes: vai direto ao resultado (encaminhar)", () => {
    const e = responderTudo(estado({ respostas: { local_dor: "trauma_deformidade" } }), pacote);
    expect(proximoPasso(e, pacote)).toEqual({ tipo: "resultado" });
    expect(resultadoInvestigacao(e, pacote).encaminhar).toBe(true);
  });

  it("aviso: pede atenção antes de seguir, mas não encaminha nem esconde testes ou conduta", () => {
    const p2 = structuredClone(pacote);
    const op = p2.regioes.ombro.perguntas[0].opcoes.find((o) => o.id === "nao_sei")!;
    op.aviso = { motivo: "Sinais não descartados.", orientacao: "Pergunte antes de seguir." };
    const e = estado({ respostas: { local_dor: "nao_sei" } });
    expect(proximoPasso(e, p2)).toEqual({
      tipo: "alerta",
      alerta: { chave: "local_dor.nao_sei", motivo: "Sinais não descartados.", orientacao: "Pergunte antes de seguir.", aviso: true },
    });
    const visto = responderTudo({ ...e, alertasVistos: ["local_dor.nao_sei"] }, p2);
    expect(proximoPasso(visto, p2).tipo).toBe("testes");
    const r = resultadoInvestigacao({ ...visto, encerrado: true }, p2);
    expect(r.encaminhar).toBe(false);
    expect(r.alertas).toEqual([]);
  });

  it("caso de exemplo com sinal de alerta precisa declarar encaminhar: true (e só ele)", () => {
    const comAlerta = { ...caso, respostas: { ...caso.respostas, local_dor: "trauma_deformidade" } };
    const r = resultadoInvestigacao({ ...estado(), respostas: comAlerta.respostas, testes: comAlerta.testes, encerrado: true }, pacote);
    const espera = { primeira: r.hipoteses[0].condicaoId, nivel: r.hipoteses[0].nivel };
    expect(avaliarCasoExemplo({ ...comAlerta, espera }, pacote)).toContain("encaminhar");
    expect(avaliarCasoExemplo({ ...comAlerta, espera: { ...espera, encaminhar: true } }, pacote)).toBeNull();
    expect(avaliarCasoExemplo({ ...caso, espera: { ...caso.espera, encaminhar: true } }, pacote)).toContain("encaminhar");
  });
});
