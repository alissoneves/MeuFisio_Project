import { beforeEach, describe, expect, it, vi } from "vitest";

type Resp = { data?: unknown; error?: { code?: string } | null };
type Op = { tabela: string; op: string; args: unknown[]; filtros: unknown[][] };

const estado = vi.hoisted(() => ({
  fila: {} as Record<string, Resp[]>,
  ops: [] as Op[],
}));

vi.mock("@/lib/organizacao", () => ({
  exigirOrganizacao: async () => ({ id: "org1", nome: "Fisio", segmento: "domiciliar" }),
}));
vi.mock("@/lib/supabase/servidor", () => ({
  criarClienteServidor: async () => ({
    from: (tabela: string) => {
      const filtros: unknown[][] = [];
      const op: Op = { tabela, op: "select", args: [], filtros };
      estado.ops.push(op);
      const proxima = (): Resp => estado.fila[tabela]?.shift() ?? { data: null, error: null };
      const filtro = (nome: string) => (...args: unknown[]) => {
        filtros.push([nome, ...args]);
        return cadeia;
      };
      const cadeia: Record<string, unknown> = {
        select: (...a: unknown[]) => {
          if (op.op === "select") op.args = a;
          return cadeia;
        },
        insert: (linha: unknown) => {
          op.op = "insert";
          op.args = [linha];
          return cadeia;
        },
        update: (valores: unknown) => {
          op.op = "update";
          op.args = [valores];
          return cadeia;
        },
        eq: filtro("eq"),
        gte: filtro("gte"),
        in: filtro("in"),
        not: filtro("not"),
        order: filtro("order"),
        limit: filtro("limit"),
        maybeSingle: async () => {
          const r = proxima();
          return { data: r.data ?? null, error: r.error ?? null };
        },
        then: (ok: (v: unknown) => unknown) => {
          const r = proxima();
          return ok({ data: r.data ?? null, error: r.error ?? null });
        },
      };
      return cadeia;
    },
  }),
}));

import {
  adicionarAdendo,
  assinarEvolucao,
  atendimentosPendentesDeEvolucao,
  evolucoesDoPaciente,
  obterEvolucao,
  salvarEvolucao,
} from "@/app/(app)/prontuario/acoes";

const AT = "20000000-0000-4000-8000-0000000000a1";
const atendimento = { data: { id: AT, paciente_id: "p1", status: "realizado" } };

function formulario(campos: Record<string, string>) {
  const f = new FormData();
  Object.entries(campos).forEach(([k, v]) => f.set(k, v));
  return f;
}
const ops = (tabela: string, op: string) => estado.ops.filter((o) => o.tabela === tabela && o.op === op);

beforeEach(() => {
  estado.fila = {};
  estado.ops.length = 0;
});

describe("salvarEvolucao", () => {
  it("recusa atendimento que não é da organização", async () => {
    estado.fila.atendimentos = [{ data: null }];
    expect(await salvarEvolucao(AT, formulario({ subjetivo: "x" }))).toEqual({
      ok: false,
      erros: { _form: "Atendimento não encontrado." },
    });
    expect(estado.ops[0].filtros).toContainEqual(["eq", "org_id", "org1"]);
  });

  it("devolve os erros por campo sem gravar", async () => {
    const r = await salvarEvolucao(AT, formulario({ subjetivo: "x", dor: "11" }));
    expect(r).toMatchObject({ ok: false, erros: { dor: "A dor vai de 0 a 10." } });
    expect(estado.ops).toHaveLength(0);
  });

  it("cria o rascunho com a organização e o paciente do atendimento, nunca os do formulário", async () => {
    estado.fila.atendimentos = [atendimento];
    estado.fila.evolucoes = [{ data: null }, {}];
    const r = await salvarEvolucao(
      AT,
      formulario({ subjetivo: "Dor 6/10", dor: "6", condutas: "TENS, Cinesio", origem: "ia", org_id: "outra", paciente_id: "outro" }),
    );
    expect(r).toEqual({ ok: true, id: AT });
    expect(ops("evolucoes", "insert")[0].args[0]).toEqual({
      org_id: "org1",
      paciente_id: "p1",
      atendimento_id: AT,
      subjetivo: "Dor 6/10",
      objetivo: "",
      avaliacao: "",
      plano: "",
      dor: 6,
      condutas: ["TENS", "Cinesio"],
      origem: "ia",
    });
  });

  it("atualiza o rascunho que já existe, em vez de criar outro", async () => {
    estado.fila.atendimentos = [atendimento];
    estado.fila.evolucoes = [{ data: { id: "e1", assinada_em: null } }, {}];
    await salvarEvolucao(AT, formulario({ subjetivo: "novo texto" }));
    expect(ops("evolucoes", "insert")).toHaveLength(0);
    const u = ops("evolucoes", "update")[0];
    expect(u.args[0]).toMatchObject({ subjetivo: "novo texto" });
    expect(u.filtros).toContainEqual(["eq", "id", "e1"]);
    expect(u.filtros).toContainEqual(["eq", "org_id", "org1"]);
  });

  it("recusa mudar uma evolução já assinada", async () => {
    estado.fila.atendimentos = [atendimento];
    estado.fila.evolucoes = [{ data: { id: "e1", assinada_em: "2026-12-01T10:00:00Z" } }];
    expect(await salvarEvolucao(AT, formulario({ subjetivo: "x" }))).toEqual({
      ok: false,
      erros: { _form: "Evolução assinada não pode ser alterada." },
    });
    expect(estado.ops.some((o) => o.op === "update" || o.op === "insert")).toBe(false);
  });
});

describe("assinarEvolucao — só sessão realizada", () => {
  it("recusa assinar atendimento que não foi realizado, sem gravar", async () => {
    for (const status of ["agendado", "confirmado", "faltou"]) {
      estado.ops.length = 0;
      estado.fila.atendimentos = [{ data: { id: AT, paciente_id: "p1", status } }];
      const r = await assinarEvolucao(AT, formulario({ plano: "Manter" }));
      expect(r).toEqual({ ok: false, erros: { _form: "Marque o atendimento como realizado antes de assinar." } });
      expect(estado.ops.some((o) => o.op === "insert" || o.op === "update")).toBe(false);
    }
  });

  it("salvar rascunho continua valendo antes de a sessão acontecer", async () => {
    estado.fila.atendimentos = [{ data: { id: AT, paciente_id: "p1", status: "agendado" } }];
    estado.fila.evolucoes = [{ data: null }, {}];
    expect((await salvarEvolucao(AT, formulario({ plano: "x" }))).ok).toBe(true);
  });
});

describe("assinarEvolucao", () => {
  it("exige ao menos um campo do SOAP e não grava", async () => {
    const r = await assinarEvolucao(AT, formulario({ subjetivo: "  ", plano: "" }));
    expect(r).toMatchObject({ ok: false, erros: { subjetivo: "Preencha ao menos um campo da evolução para assinar." } });
    expect(estado.ops).toHaveLength(0);
  });

  it("grava e assina numa só escrita", async () => {
    estado.fila.atendimentos = [atendimento];
    estado.fila.evolucoes = [{ data: null }, {}];
    expect(await assinarEvolucao(AT, formulario({ plano: "Manter" }))).toEqual({ ok: true, id: AT });
    const linha = ops("evolucoes", "insert")[0].args[0] as { assinada_em: string };
    expect(typeof linha.assinada_em).toBe("string");
  });

  it("assina também o rascunho que já existia", async () => {
    estado.fila.atendimentos = [atendimento];
    estado.fila.evolucoes = [{ data: { id: "e1", assinada_em: null } }, {}];
    await assinarEvolucao(AT, formulario({ plano: "Manter" }));
    expect((ops("evolucoes", "update")[0].args[0] as { assinada_em: string }).assinada_em).toEqual(expect.any(String));
  });
});

describe("adicionarAdendo", () => {
  const EV = "30000000-0000-4000-8000-0000000000c1";

  it("grava o adendo na organização", async () => {
    estado.fila.adendos = [{}];
    expect(await adicionarAdendo(EV, formulario({ texto: " Corrigindo a dor " }))).toEqual({ ok: true, id: EV });
    expect(ops("adendos", "insert")[0].args[0]).toEqual({ org_id: "org1", evolucao_id: EV, texto: "Corrigindo a dor" });
  });

  it("recusa texto vazio sem gravar", async () => {
    const r = await adicionarAdendo(EV, formulario({ texto: " " }));
    expect(r).toMatchObject({ ok: false, erros: { texto: "Escreva o adendo." } });
    expect(estado.ops).toHaveLength(0);
  });

  it("evolução não assinada (recusada pelo banco) vira mensagem clara", async () => {
    estado.fila.adendos = [{ error: { code: "42501" } }];
    expect(await adicionarAdendo(EV, formulario({ texto: "x" }))).toEqual({
      ok: false,
      erros: { _form: "Só uma evolução assinada recebe adendo." },
    });
  });
});

describe("consultas", () => {
  it("obterEvolucao devolve a evolução com os adendos, ou nulo", async () => {
    estado.fila.evolucoes = [
      {
        data: {
          id: "e1", atendimento_id: AT, paciente_id: "p1", subjetivo: "s", objetivo: "o", avaliacao: "a", plano: "p",
          dor: 4, condutas: ["TENS"], origem: "manual", assinada_em: null,
          adendos: [{ id: "d1", texto: "t", criado_em: "2026-12-02T10:00:00Z" }],
        },
      },
    ];
    const r = await obterEvolucao(AT);
    expect(r).toMatchObject({ id: "e1", dor: 4, adendos: [{ id: "d1" }] });
    expect(estado.ops[0].filtros).toContainEqual(["eq", "atendimento_id", AT]);
    expect(estado.ops[0].filtros).toContainEqual(["eq", "org_id", "org1"]);
    expect(await obterEvolucao(AT)).toBeNull();
  });

  it("evolucoesDoPaciente lista da mais recente para a mais antiga", async () => {
    estado.fila.evolucoes = [{ data: [{ id: "e1" }] }];
    expect(await evolucoesDoPaciente("p1")).toEqual([{ id: "e1" }]);
    expect(estado.ops[0].filtros).toContainEqual(["eq", "paciente_id", "p1"]);
    expect(estado.ops[0].filtros).toContainEqual(["order", "criado_em", { ascending: false }]);
  });

  it("pendências: uma consulta só, com a evolução embutida, sem lista de ids na URL", async () => {
    const base = { duracao_min: 50, tipo: "sessao", local: "domicilio", endereco: null, valor: null, observacoes: null, remarcacao_pedida_em: null, recorrencia_id: null, turma_id: null, reposicao_de: null };
    const linha = (id: string, evolucoes: unknown, extra: Record<string, unknown> = {}) => ({
      ...base, id, paciente_id: "p" + id, inicio: "2026-12-01T12:00:00Z", status: "realizado", pacientes: { id: "p" + id, nome: id }, evolucoes, ...extra,
    });
    estado.fila.atendimentos = [
      {
        data: [
          linha("a1", null),
          linha("a2", { assinada_em: "2026-12-02T10:00:00Z" }),
          linha("a3", { assinada_em: null }),
          linha("a4", [{ assinada_em: "2026-12-02T10:00:00Z" }]),
          linha("a5", null, { tipo: "aula", turma_id: "t1" }),
        ],
      },
    ];
    const r = await atendimentosPendentesDeEvolucao();
    expect(r.map((a) => a.id)).toEqual(["a1", "a3"]);
    expect(estado.ops.filter((o) => o.tabela === "evolucoes")).toHaveLength(0);
    const busca = estado.ops.find((o) => o.tabela === "atendimentos")!;
    expect(String(busca.args[0])).toContain("evolucoes(assinada_em)");
    expect(busca.filtros).toContainEqual(["eq", "status", "realizado"]);
    expect(busca.filtros.some((f) => f[0] === "gte" && f[1] === "inicio")).toBe(true);
  });
});
