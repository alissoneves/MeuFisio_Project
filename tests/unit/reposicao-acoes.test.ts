import { beforeEach, describe, expect, it, vi } from "vitest";

type Resp = { data: unknown; error?: { code?: string } | null };
type Op = { tabela: string; op: string; args: unknown[]; filtros: unknown[][] };

const estado = vi.hoisted(() => ({
  // Respostas consumidas na ordem das consultas de cada tabela.
  fila: {} as Record<string, Resp[]>,
  ops: [] as Op[],
}));

vi.mock("next/navigation", () => ({
  redirect: (destino: string) => {
    throw new Error(`REDIRECT:${destino}`);
  },
}));
vi.mock("@/lib/links-servidor", () => ({ criarLinkConfirmacao: async () => "/c/x" }));
vi.mock("@/lib/organizacao", () => ({
  exigirOrganizacao: async () => ({ id: "org1", nome: "Estudio", segmento: "pilates" }),
}));
vi.mock("@/lib/supabase/servidor", () => ({
  criarClienteServidor: async () => ({
    auth: { getUser: async () => ({ data: { user: { id: "u1" } } }) },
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
        eq: filtro("eq"),
        neq: filtro("neq"),
        in: filtro("in"),
        gte: filtro("gte"),
        lt: filtro("lt"),
        not: filtro("not"),
        order: filtro("order"),
        limit: filtro("limit"),
        single: async () => {
          const r = proxima();
          return { data: r.data, error: r.error ?? null };
        },
        maybeSingle: async () => {
          const r = proxima();
          return { data: r.data, error: r.error ?? null };
        },
        then: (ok: (v: unknown) => unknown) => {
          const r = proxima();
          return ok({ data: r.data, error: r.error ?? null });
        },
      };
      return cadeia;
    },
  }),
}));

import { aulasComVaga, marcarReposicao } from "@/app/(app)/agenda/acoes";

const DAQUI = (dias: number) => new Date(Date.now() + dias * 86_400_000).toISOString();
const ORIGEM = { id: "a0", paciente_id: "p1", turma_id: "tA", status: "faltou", inicio: DAQUI(-1) };

beforeEach(() => {
  estado.fila = {};
  estado.ops.length = 0;
});

describe("aulasComVaga", () => {
  it("devolve só as aulas futuras de outras turmas com vaga, contando as ocupadas sem os cancelados", async () => {
    const inicioB = DAQUI(2);
    const inicioC = DAQUI(3);
    estado.fila.atendimentos = [
      { data: ORIGEM },
      {
        data: [
          { turma_id: "tB", paciente_id: "p5", inicio: inicioB, status: "agendado", turmas: { nome: "Quarta", capacidade: 2, ativa: true } },
          { turma_id: "tB", paciente_id: "p6", inicio: inicioB, status: "confirmado", turmas: { nome: "Quarta", capacidade: 2, ativa: true } },
          { turma_id: "tC", paciente_id: "p7", inicio: inicioC, status: "agendado", turmas: { nome: "Sexta", capacidade: 2, ativa: true } },
          { turma_id: "tC", paciente_id: "p8", inicio: inicioC, status: "cancelado", turmas: { nome: "Sexta", capacidade: 2, ativa: true } },
          { turma_id: "tA", paciente_id: "p9", inicio: DAQUI(4), status: "agendado", turmas: { nome: "Terça", capacidade: 5, ativa: true } },
        ],
      },
    ];
    const r = await aulasComVaga("a0");
    expect(r.map((a) => [a.turma_id, a.vagas])).toEqual([["tC", 1]]);
    const consulta = estado.ops.filter((o) => o.tabela === "atendimentos")[1];
    expect(consulta.filtros).toContainEqual(["eq", "org_id", "org1"]);
  });

  it("não oferece aula onde o próprio aluno já está nem de turma arquivada", async () => {
    estado.fila.atendimentos = [
      { data: ORIGEM },
      {
        data: [
          { turma_id: "tB", paciente_id: "p1", inicio: DAQUI(2), status: "agendado", turmas: { nome: "Quarta", capacidade: 4, ativa: true } },
          { turma_id: "tD", paciente_id: "p2", inicio: DAQUI(3), status: "agendado", turmas: { nome: "Velha", capacidade: 4, ativa: false } },
        ],
      },
    ];
    expect(await aulasComVaga("a0")).toEqual([]);
  });

  it("não oferece o horário onde o aluno já tem uma linha cancelada (o banco recusaria a duplicata)", async () => {
    const INICIO_B = DAQUI(2);
    estado.fila.atendimentos = [
      { data: ORIGEM },
      {
        data: [
          { turma_id: "tB", paciente_id: "p1", inicio: INICIO_B, status: "cancelado", turmas: { nome: "Quarta", capacidade: 4, ativa: true } },
          { turma_id: "tB", paciente_id: "p5", inicio: INICIO_B, status: "agendado", turmas: { nome: "Quarta", capacidade: 4, ativa: true } },
          { turma_id: "tC", paciente_id: "p7", inicio: DAQUI(3), status: "agendado", turmas: { nome: "Sexta", capacidade: 4, ativa: true } },
        ],
      },
    ];
    expect((await aulasComVaga("a0")).map((a) => a.turma_id)).toEqual(["tC"]);
  });

  it("origem que não é aula de turma não tem candidatas", async () => {
    estado.fila.atendimentos = [{ data: { ...ORIGEM, turma_id: null } }];
    expect(await aulasComVaga("a0")).toEqual([]);
  });
});

describe("marcarReposicao", () => {
  const INICIO = DAQUI(3);
  const destino = { data: [{ id: "x", duracao_min: 50, profissional_id: "u1" }] };

  it("recusa aula que não foi falta nem cancelamento", async () => {
    estado.fila.atendimentos = [{ data: { ...ORIGEM, status: "agendado" } }];
    const r = await marcarReposicao("a0", "tB", INICIO);
    expect(r).toEqual({ ok: false, erros: { _form: "Só uma aula perdida (falta ou cancelamento) pode ter reposição." } });
    expect(estado.ops.some((o) => o.op === "insert")).toBe(false);
  });

  it("recusa origem que não é aula de turma", async () => {
    estado.fila.atendimentos = [{ data: { ...ORIGEM, turma_id: null } }];
    const r = await marcarReposicao("a0", "tB", INICIO);
    expect(r.ok).toBe(false);
  });

  it("recusa origem inexistente ou de outra organização", async () => {
    estado.fila.atendimentos = [{ data: null }];
    expect(await marcarReposicao("a0", "tB", INICIO)).toEqual({ ok: false, erros: { _form: "Aula não encontrada." } });
  });

  it("recusa a mesma turma", async () => {
    estado.fila.atendimentos = [{ data: ORIGEM }];
    expect(await marcarReposicao("a0", "tA", INICIO)).toEqual({ ok: false, erros: { _form: "Escolha a aula de outra turma." } });
  });

  it("recusa quando a aula já tem reposição ativa", async () => {
    estado.fila.atendimentos = [{ data: ORIGEM }, { data: [{ id: "r1" }] }];
    expect(await marcarReposicao("a0", "tB", INICIO)).toEqual({ ok: false, erros: { _form: "Essa aula já tem reposição." } });
    const busca = estado.ops.filter((o) => o.tabela === "atendimentos")[1];
    expect(busca.filtros).toContainEqual(["eq", "reposicao_de", "a0"]);
    expect(busca.filtros).toContainEqual(["neq", "status", "cancelado"]);
  });

  it("recusa horário que não é uma aula existente da turma ou já passou", async () => {
    estado.fila.atendimentos = [{ data: ORIGEM }, { data: [] }, { data: [] }];
    expect(await marcarReposicao("a0", "tB", INICIO)).toEqual({ ok: false, erros: { _form: "Essa aula não existe mais." } });
    estado.fila.atendimentos = [{ data: ORIGEM }, { data: [] }, destino];
    expect(await marcarReposicao("a0", "tB", DAQUI(-2))).toEqual({ ok: false, erros: { _form: "Essa aula não existe mais." } });
  });

  it("destino sem vaga (trigger do banco) vira mensagem clara", async () => {
    estado.fila.atendimentos = [{ data: ORIGEM }, { data: [] }, destino, { data: null, error: { code: "P0001" } }];
    expect(await marcarReposicao("a0", "tB", INICIO)).toEqual({ ok: false, erros: { _form: "Essa aula ficou sem vaga." } });
  });

  it("caso feliz grava a aula do aluno na outra turma, ligada à aula perdida, e vai para a agenda do dia", async () => {
    estado.fila.atendimentos = [{ data: ORIGEM }, { data: [] }, destino, { data: null, error: null }];
    await expect(marcarReposicao("a0", "tB", INICIO)).rejects.toThrow(/^REDIRECT:\/agenda\?d=\d{4}-\d{2}-\d{2}$/);
    const insercao = estado.ops.find((o) => o.op === "insert")!;
    expect(insercao.args[0]).toMatchObject({
      org_id: "org1",
      paciente_id: "p1",
      turma_id: "tB",
      tipo: "aula",
      status: "agendado",
      reposicao_de: "a0",
      duracao_min: 50,
      inicio: INICIO,
    });
  });
});
