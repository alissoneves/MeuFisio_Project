import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type Resp = { data?: unknown; error?: { code?: string } | null };
type Op = { tabela: string; op: string; args: unknown[]; filtros: unknown[][] };

const estado = vi.hoisted(() => ({ fila: {} as Record<string, Resp[]>, ops: [] as Op[] }));

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/organizacao", () => ({ exigirOrganizacao: async () => ({ id: "org1", nome: "Fisio", segmento: "domiciliar" }) }));
vi.mock("@/lib/escalas-servidor", () => ({
  obterEscala: async (id: string) => (id === "end_dor" ? { id, nome: "END" } : null),
}));
vi.mock("@/lib/supabase/servidor", () => ({
  criarClienteServidor: async () => ({
    from: (tabela: string) => {
      const filtros: unknown[][] = [];
      const op: Op = { tabela, op: "select", args: [], filtros };
      estado.ops.push(op);
      const terminal = async () => {
        const r = estado.fila[`${tabela}.${op.op}`]?.shift() ?? estado.fila[tabela]?.shift() ?? { data: null, error: null };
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
        delete: () => ((op.op = "delete"), cadeia),
        eq: filtro("eq"),
        lte: filtro("lte"),
        order: filtro("order"),
        maybeSingle: terminal,
        then: (ok: (v: unknown) => unknown) => terminal().then(ok),
      };
      return cadeia;
    },
  }),
}));

import { lembretesDeHoje, programarReenvio, reenviosDoPaciente } from "@/app/(app)/avaliacoes/reenvios";
import { avancarLembrete } from "@/lib/reenvios-servidor";
import { criarClienteServidor } from "@/lib/supabase/servidor";

const ops = (t: string, o: string) => estado.ops.filter((x) => x.tabela === t && x.op === o);
const PAC = "10000000-0000-4000-8000-0000000000a1";

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-03T15:00:00Z"));
  estado.fila = {};
  estado.ops = [];
});
afterEach(() => vi.useRealTimers());

describe("programarReenvio", () => {
  it("intervalo fora de 7, 14 e 30 e escala que o paciente não responde são recusados sem consultar", async () => {
    expect((await programarReenvio(PAC, "end_dor", 10)).ok).toBe(false);
    expect((await programarReenvio(PAC, "berg", 7)).ok).toBe(false);
    expect(estado.ops).toHaveLength(0);
  });

  it("primeiro lembrete: insere com a próxima data a partir de hoje", async () => {
    estado.fila["pacientes.select"] = [{ data: { id: PAC, ativo: true } }];
    estado.fila["reenvios_programados.select"] = [{ data: null }];
    expect((await programarReenvio(PAC, "end_dor", 14)).ok).toBe(true);
    expect(ops("reenvios_programados", "insert")[0].args[0]).toEqual({
      org_id: "org1",
      paciente_id: PAC,
      escala_id: "end_dor",
      intervalo_dias: 14,
      proximo_em: "2026-12-17",
    });
  });

  it("já existindo, atualiza o intervalo e a data (sem duplicar)", async () => {
    estado.fila["pacientes.select"] = [{ data: { id: PAC, ativo: true } }];
    estado.fila["reenvios_programados.select"] = [{ data: { id: "r1" } }];
    await programarReenvio(PAC, "end_dor", 7);
    expect(ops("reenvios_programados", "insert")).toHaveLength(0);
    const u = ops("reenvios_programados", "update")[0];
    expect(u.args[0]).toEqual({ intervalo_dias: 7, proximo_em: "2026-12-10" });
    expect(u.filtros).toEqual(expect.arrayContaining([["eq", "id", "r1"], ["eq", "org_id", "org1"]]));
  });

  it("null cancela o lembrete", async () => {
    expect((await programarReenvio(PAC, "end_dor", null)).ok).toBe(true);
    const d = ops("reenvios_programados", "delete")[0];
    expect(d.filtros).toEqual(expect.arrayContaining([["eq", "org_id", "org1"], ["eq", "paciente_id", PAC], ["eq", "escala_id", "end_dor"]]));
  });

  it("paciente arquivado ou de outra organização é recusado", async () => {
    estado.fila["pacientes.select"] = [{ data: { id: PAC, ativo: false } }, { data: null }];
    expect((await programarReenvio(PAC, "end_dor", 7)).ok).toBe(false);
    expect((await programarReenvio(PAC, "end_dor", 7)).ok).toBe(false);
    expect(ops("reenvios_programados", "insert")).toHaveLength(0);
  });

  it("dois salvamentos ao mesmo tempo: se o insert bate no único (23505), atualiza em vez de dar erro", async () => {
    estado.fila["pacientes.select"] = [{ data: { id: PAC, ativo: true } }];
    estado.fila["reenvios_programados.select"] = [{ data: null }, { data: { id: "r1" } }];
    estado.fila["reenvios_programados.insert"] = [{ error: { code: "23505" } }];
    expect((await programarReenvio(PAC, "end_dor", 14)).ok).toBe(true);
    expect(ops("reenvios_programados", "update")[0].args[0]).toEqual({ intervalo_dias: 14, proximo_em: "2026-12-17" });
  });

  it("erro do banco vira mensagem genérica", async () => {
    estado.fila["pacientes.select"] = [{ data: { id: PAC, ativo: true } }];
    estado.fila["reenvios_programados.select"] = [{ data: null }];
    estado.fila["reenvios_programados.insert"] = [{ error: { code: "XX000" } }];
    expect(await programarReenvio(PAC, "end_dor", 7)).toEqual({ ok: false, erros: { _form: "Não foi possível salvar. Tente novamente." } });
  });
});

describe("leitura", () => {
  it("reenviosDoPaciente filtra por organização e paciente", async () => {
    estado.fila["reenvios_programados.select"] = [{ data: [{ escala_id: "end_dor", intervalo_dias: 14, proximo_em: "2026-12-17" }] }];
    expect(await reenviosDoPaciente(PAC)).toEqual([{ escala_id: "end_dor", intervalo_dias: 14, proximo_em: "2026-12-17" }]);
    expect(ops("reenvios_programados", "select")[0].filtros).toEqual(expect.arrayContaining([["eq", "org_id", "org1"], ["eq", "paciente_id", PAC]]));
  });

  it("lembretesDeHoje traz só os vencidos até hoje, de pacientes ativos, com o nome da escala", async () => {
    estado.fila["reenvios_programados.select"] = [
      {
        data: [
          { id: "r1", paciente_id: PAC, escala_id: "end_dor", pacientes: { nome: "Maria Souza", ativo: true } },
          { id: "r2", paciente_id: "p2", escala_id: "end_dor", pacientes: { nome: "Arquivado", ativo: false } },
        ],
      },
    ];
    const r = await lembretesDeHoje();
    expect(r).toEqual([{ id: "r1", pacienteId: PAC, paciente: "Maria Souza", escalaId: "end_dor", escala: "END" }]);
    const f = ops("reenvios_programados", "select")[0].filtros;
    expect(f).toEqual(expect.arrayContaining([["eq", "org_id", "org1"], ["lte", "proximo_em", "2026-12-03"]]));
  });
});

describe("avancarLembrete", () => {
  it("move a próxima data para hoje + intervalo e sai de Hoje", async () => {
    estado.fila["reenvios_programados.select"] = [{ data: { id: "r1", intervalo_dias: 14 } }];
    const supabase = await criarClienteServidor();
    await avancarLembrete(supabase, "org1", PAC, "end_dor");
    expect(ops("reenvios_programados", "update")[0].args[0]).toEqual({ proximo_em: "2026-12-17" });
  });

  it("sem lembrete ativo não faz nada", async () => {
    estado.fila["reenvios_programados.select"] = [{ data: null }];
    const supabase = await criarClienteServidor();
    await avancarLembrete(supabase, "org1", PAC, "end_dor");
    expect(ops("reenvios_programados", "update")).toHaveLength(0);
  });

  it("falha ao atualizar não derruba o envio (não lança)", async () => {
    estado.fila["reenvios_programados.select"] = [{ data: { id: "r1", intervalo_dias: 7 } }];
    estado.fila["reenvios_programados.update"] = [{ error: { code: "XX000" } }];
    const supabase = await criarClienteServidor();
    await expect(avancarLembrete(supabase, "org1", PAC, "end_dor")).resolves.toBeUndefined();
  });
});
