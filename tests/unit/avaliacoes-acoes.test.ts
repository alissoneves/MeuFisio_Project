import { beforeEach, describe, expect, it, vi } from "vitest";

type Resp = { data?: unknown; error?: { code?: string } | null };
type Op = { quem: string; tabela: string; op: string; args: unknown[]; filtros: unknown[][] };

const estado = vi.hoisted(() => ({ fila: {} as Record<string, Resp[]>, ops: [] as Op[] }));

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/organizacao", () => ({ exigirOrganizacao: async () => ({ id: "org1", nome: "Fisio", segmento: "domiciliar" }) }));
vi.mock("@/lib/escalas-servidor", () => {
  const escala = (id: string) => ({
    id,
    nome: id === "end_dor" ? "END" : "Berg",
    referencia: "r",
    licenca: "livre",
    itens: [{ id: "intensidade", texto: "Dor?", opcoes: [{ valor: 0, rotulo: "0" }, { valor: 5, rotulo: "5" }] }],
    faixas: [{ min: 0, max: 5, nivel: "baixo", interpretacao: "Faixa" }],
  });
  return {
    obterEscala: async (id: string) => {
      if (id === "quebra") throw new Error("pacote ilegível");
      return id === "end_dor" || id === "berg" ? escala(id) : null;
    },
  };
});

function cliente(quem: string) {
  return {
    from: (tabela: string) => {
      const filtros: unknown[][] = [];
      const op: Op = { quem, tabela, op: "select", args: [], filtros };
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
        in: filtro("in"),
        gte: filtro("gte"),
        order: filtro("order"),
        limit: filtro("limit"),
        single: terminal,
        maybeSingle: terminal,
        then: (ok: (v: unknown) => unknown) => terminal().then(ok),
      };
      return cadeia;
    },
  };
}
vi.mock("@/lib/supabase/servidor", () => ({ criarClienteServidor: async () => cliente("servidor") }));
vi.mock("@/lib/supabase/admin", () => ({ criarClienteAdmin: () => cliente("admin") }));

import { avaliacoesDoPaciente, criarQuestionario, registrarAvaliacao, respostasRecentes } from "@/app/(app)/avaliacoes/acoes";

const ops = (tabela: string, op: string) => estado.ops.filter((o) => o.tabela === tabela && o.op === op);

beforeEach(() => {
  estado.fila = {};
  estado.ops = [];
});

describe("registrarAvaliacao", () => {
  it("pontua no servidor e grava pelo client admin, na organização do usuário", async () => {
    estado.fila.pacientes = [{ data: { id: "p1" } }];
    estado.fila.avaliacoes = [{ data: { id: "a1" } }];
    const r = await registrarAvaliacao("p1", "berg", { intensidade: 5 });
    expect(r).toEqual({ ok: true, id: "a1" });
    const ins = ops("avaliacoes", "insert")[0];
    expect(ins.quem).toBe("admin");
    expect(ins.args[0]).toMatchObject({ org_id: "org1", paciente_id: "p1", escala_id: "berg", total: 5, maximo: 5, origem: "profissional" });
    expect(ops("pacientes", "select")[0].filtros).toContainEqual(["eq", "org_id", "org1"]);
  });

  it("recusa escala inexistente, respostas inválidas e paciente de outra organização", async () => {
    estado.fila.pacientes = [{ data: { id: "p1" } }];
    expect((await registrarAvaliacao("p1", "nada", { intensidade: 5 })).ok).toBe(false);
    expect((await registrarAvaliacao("p1", "berg", { intensidade: 9 })).ok).toBe(false);
    estado.fila.pacientes = [{ data: null }];
    expect((await registrarAvaliacao("p-outro", "berg", { intensidade: 5 })).ok).toBe(false);
    expect(ops("avaliacoes", "insert")).toHaveLength(0);
  });
});

describe("criarQuestionario", () => {
  it("cria o questionário e o link de 7 dias (só o hash vai ao banco) e devolve o caminho /q/<token>", async () => {
    estado.fila.pacientes = [{ data: { id: "p1" } }];
    estado.fila.questionarios_enviados = [{ data: { id: "q1" } }];
    const r = await criarQuestionario("p1", "end_dor");
    expect(r.ok).toBe(true);
    const token = r.ok ? r.caminho.replace("/q/", "") : "";
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    const link = ops("links_publicos", "insert")[0].args[0] as Record<string, unknown>;
    expect(link).toMatchObject({ org_id: "org1", tipo: "q", alvo_id: "q1" });
    expect(link.token_hash).toMatch(/^[0-9a-f]{64}$/);
    expect(JSON.stringify(link)).not.toContain(token);
    const dias = (new Date(link.expira_em as string).getTime() - Date.now()) / 86_400_000;
    expect(dias).toBeGreaterThan(6.9);
    expect(dias).toBeLessThan(7.1);
  });

  it("enviar o questionário avança o lembrete de reenvio do paciente e da escala", async () => {
    estado.fila.pacientes = [{ data: { id: "p1" } }];
    estado.fila.questionarios_enviados = [{ data: { id: "q1" } }];
    estado.fila.reenvios_programados = [{ data: { id: "r1", intervalo_dias: 14 } }];
    expect((await criarQuestionario("p1", "end_dor")).ok).toBe(true);
    const u = ops("reenvios_programados", "update")[0];
    expect(String((u.args[0] as { proximo_em: string }).proximo_em)).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(u.filtros).toContainEqual(["eq", "id", "r1"]);
  });

  it("falha ao avançar o lembrete não impede o envio", async () => {
    estado.fila.pacientes = [{ data: { id: "p1" } }];
    estado.fila.questionarios_enviados = [{ data: { id: "q1" } }];
    estado.fila.reenvios_programados = [{ data: { id: "r1", intervalo_dias: 7 } }, { error: { code: "XX000" } }];
    expect((await criarQuestionario("p1", "end_dor")).ok).toBe(true);
  });

  it("recusa escala que o paciente não responde e paciente de outra organização", async () => {
    estado.fila.pacientes = [{ data: { id: "p1" } }];
    expect((await criarQuestionario("p1", "berg")).ok).toBe(false);
    estado.fila.pacientes = [{ data: null }];
    expect((await criarQuestionario("p-outro", "end_dor")).ok).toBe(false);
    expect(ops("questionarios_enviados", "insert")).toHaveLength(0);
  });
});

describe("consultas", () => {
  it("avaliacoesDoPaciente filtra por organização e paciente", async () => {
    estado.fila.avaliacoes = [{ data: [{ id: "a1", escala_id: "end_dor", total: 4, maximo: 10, faixa: null, origem: "paciente", criado_em: "2026-12-01T00:00:00Z" }] }];
    expect(await avaliacoesDoPaciente("p1")).toHaveLength(1);
    const f = ops("avaliacoes", "select")[0].filtros;
    expect(f).toContainEqual(["eq", "org_id", "org1"]);
    expect(f).toContainEqual(["eq", "paciente_id", "p1"]);
  });

  it("respostasRecentes traz o escore e o anterior da mesma escala e paciente", async () => {
    estado.fila.avaliacoes = [
      { data: [{ id: "a2", paciente_id: "p1", escala_id: "end_dor", total: 6, criado_em: "2026-12-03T12:00:00Z", pacientes: { nome: "Maria Souza" } }] },
      {
        data: [
          { paciente_id: "p1", escala_id: "end_dor", total: 3, criado_em: "2026-12-01T12:00:00Z" },
          { paciente_id: "p1", escala_id: "end_dor", total: 6, criado_em: "2026-12-03T12:00:00Z" },
          { paciente_id: "p1", escala_id: "berg", total: 40, criado_em: "2026-12-02T12:00:00Z" },
        ],
      },
    ];
    expect(await respostasRecentes()).toEqual([{ id: "a2", pacienteId: "p1", paciente: "Maria Souza", escala: "END", total: 6, antes: 3 }]);
    const f = ops("avaliacoes", "select")[0].filtros;
    expect(f).toContainEqual(["eq", "origem", "paciente"]);
    expect(f).toContainEqual(["eq", "org_id", "org1"]);
  });

  it("se o conteúdo das escalas não carrega, mostra o id da escala em vez de derrubar a tela Hoje", async () => {
    estado.fila.avaliacoes = [
      { data: [{ id: "a9", paciente_id: "p1", escala_id: "quebra", total: 2, criado_em: "2026-12-03T12:00:00Z", pacientes: { nome: "Maria" } }] },
      { data: [] },
    ];
    expect(await respostasRecentes()).toEqual([{ id: "a9", pacienteId: "p1", paciente: "Maria", escala: "quebra", total: 2, antes: null }]);
  });

  it("sem respostas recentes não faz a segunda consulta", async () => {
    estado.fila.avaliacoes = [{ data: [] }];
    expect(await respostasRecentes()).toEqual([]);
    expect(ops("avaliacoes", "select")).toHaveLength(1);
  });
});
