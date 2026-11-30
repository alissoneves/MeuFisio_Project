import { beforeEach, describe, expect, it, vi } from "vitest";

type Resp = { data?: unknown; error?: { code?: string } | null };
type Op = { tabela: string; op: string; args: unknown[]; filtros: unknown[][] };

const estado = vi.hoisted(() => ({ fila: {} as Record<string, Resp[]>, ops: [] as Op[] }));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/escalas-servidor", () => ({
  obterEscala: async (id: string) =>
    id === "end_dor"
      ? {
          id: "end_dor",
          nome: "END",
          referencia: "r",
          licenca: "livre",
          itens: [{ id: "intensidade", texto: "Dor?", opcoes: [{ valor: 0, rotulo: "0" }, { valor: 5, rotulo: "5" }, { valor: 10, rotulo: "10" }] }],
          faixas: [{ min: 0, max: 4, nivel: "baixo", interpretacao: "Leve" }, { min: 5, max: 10, nivel: "alto", interpretacao: "Forte" }],
        }
      : id === "berg"
        ? { id: "berg", nome: "Berg", referencia: "r", licenca: "livre", itens: [{ id: "x", texto: "t", opcoes: [{ valor: 0, rotulo: "0" }] }], faixas: [] }
        : null,
}));
vi.mock("@/lib/supabase/admin", () => ({
  criarClienteAdmin: () => ({
    from: (tabela: string) => {
      const filtros: unknown[][] = [];
      const op: Op = { tabela, op: "select", args: [], filtros };
      estado.ops.push(op);
      const terminal = async () => {
        const r = estado.fila[tabela]?.shift() ?? { data: null, error: null };
        return { data: r.data ?? null, error: r.error ?? null };
      };
      const filtro = (nome: string) => (...a: unknown[]) => {
        filtros.push([nome, ...a]);
        return cadeia;
      };
      const cadeia: Record<string, unknown> = {
        select: () => cadeia,
        insert: (v: unknown) => ((op.op = "insert"), (op.args = [v]), cadeia),
        update: (v: unknown) => ((op.op = "update"), (op.args = [v]), cadeia),
        eq: filtro("eq"),
        is: filtro("is"),
        single: terminal,
        maybeSingle: terminal,
        then: (ok: (v: unknown) => unknown) => terminal().then(ok),
      };
      return cadeia;
    },
  }),
}));

import { buscarQuestionario, responderQuestionario } from "@/lib/questionario-servidor";

const futuro = () => new Date(Date.now() + 3600_000).toISOString();
const passado = () => new Date(Date.now() - 3600_000).toISOString();
const link = (expira = futuro()) => ({ data: { alvo_id: "q1", org_id: "org1", expira_em: expira } });
const questionario = (extra: Record<string, unknown> = {}) => ({
  data: { id: "q1", org_id: "org1", paciente_id: "p1", escala_id: "end_dor", expira_em: futuro(), respondido_em: null, pacientes: { nome: "Maria Souza" }, ...extra },
});
const ops = (tabela: string, op: string) => estado.ops.filter((o) => o.tabela === tabela && o.op === op);

beforeEach(() => {
  estado.fila = {};
  estado.ops = [];
});

describe("buscarQuestionario", () => {
  it("devolve a escala e só o primeiro nome do paciente", async () => {
    estado.fila.links_publicos = [link()];
    estado.fila.questionarios_enviados = [questionario()];
    const r = await buscarQuestionario("tok");
    expect(r?.primeiroNome).toBe("Maria");
    expect(r?.escala.id).toBe("end_dor");
    expect(JSON.stringify(r)).not.toContain("Souza");
    expect(ops("links_publicos", "select")[0].filtros).toContainEqual(["eq", "tipo", "q"]);
  });

  it.each([
    ["link inexistente", { links_publicos: [{ data: null }] }],
    ["link expirado", { links_publicos: [link(passado())] }],
    ["questionário já respondido", { links_publicos: [link()], questionarios_enviados: [questionario({ respondido_em: passado() })] }],
    ["questionário expirado", { links_publicos: [link()], questionarios_enviados: [questionario({ expira_em: passado() })] }],
    ["escala que o paciente não responde", { links_publicos: [link()], questionarios_enviados: [questionario({ escala_id: "berg" })] }],
    ["escala inexistente", { links_publicos: [link()], questionarios_enviados: [questionario({ escala_id: "nada" })] }],
  ])("%s: nega sem revelar nada", async (_nome, fila) => {
    estado.fila = fila as Record<string, Resp[]>;
    expect(await buscarQuestionario("tok")).toBeNull();
  });
});

describe("responderQuestionario", () => {
  it("pontua no servidor, grava a avaliação do paciente e vincula ao questionário", async () => {
    estado.fila.links_publicos = [link()];
    estado.fila.questionarios_enviados = [questionario(), { data: [{ id: "q1" }] }, { data: null }];
    estado.fila.avaliacoes = [{ data: { id: "a1" } }];
    expect(await responderQuestionario("tok", { intensidade: 5 })).toBe("ok");
    const ins = ops("avaliacoes", "insert")[0].args[0] as Record<string, unknown>;
    expect(ins).toMatchObject({ org_id: "org1", paciente_id: "p1", escala_id: "end_dor", total: 5, maximo: 10, faixa: "Forte", origem: "paciente", respostas: { intensidade: 5 } });
    const ups = ops("questionarios_enviados", "update");
    expect(ups[0].filtros).toContainEqual(["is", "respondido_em", null]);
    expect(ups[1].args[0]).toEqual({ avaliacao_id: "a1" });
  });

  it("respostas inválidas não gravam nada", async () => {
    estado.fila.links_publicos = [link()];
    estado.fila.questionarios_enviados = [questionario()];
    expect(await responderQuestionario("tok", { intensidade: 7 })).toBe("invalido");
    expect(await responderQuestionario("tok", {})).toBe("invalido");
    expect(ops("avaliacoes", "insert")).toHaveLength(0);
    expect(ops("questionarios_enviados", "update")).toHaveLength(0);
  });

  it("resposta simultânea: quem perde a disputa não grava avaliação", async () => {
    estado.fila.links_publicos = [link()];
    estado.fila.questionarios_enviados = [questionario(), { data: [] }];
    expect(await responderQuestionario("tok", { intensidade: 5 })).toBe("invalido");
    expect(ops("avaliacoes", "insert")).toHaveLength(0);
  });

  it("se a gravação da avaliação falha, libera o questionário para tentar de novo", async () => {
    estado.fila.links_publicos = [link()];
    estado.fila.questionarios_enviados = [questionario(), { data: [{ id: "q1" }] }, { data: null }];
    estado.fila.avaliacoes = [{ error: { code: "XX000" } }];
    expect(await responderQuestionario("tok", { intensidade: 5 })).toBe("invalido");
    const ups = ops("questionarios_enviados", "update");
    expect(ups[1].args[0]).toEqual({ respondido_em: null });
  });
});
