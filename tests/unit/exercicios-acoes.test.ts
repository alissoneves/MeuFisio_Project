import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type Resp = { data?: unknown; error?: { code?: string } | null };
type Op = { tabela: string; op: string; args: unknown[]; filtros: unknown[][] };

const estado = vi.hoisted(() => ({
  fila: {} as Record<string, Resp[]>,
  ops: [] as Op[],
  rpc: [] as Resp[],
  chamadas: [] as { nome: string; args: Record<string, unknown> }[],
}));

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: (d: string) => {
    throw new Error(`REDIRECT:${d}`);
  },
}));
vi.mock("@/lib/organizacao", () => ({ exigirOrganizacao: async () => ({ id: "org1", nome: "Fisio", segmento: "domiciliar" }) }));
vi.mock("@/lib/supabase/servidor", () => ({
  criarClienteServidor: async () => ({
    rpc: async (nome: string, args: Record<string, unknown>) => {
      estado.chamadas.push({ nome, args });
      const r = estado.rpc.shift() ?? { data: null, error: null };
      return { data: r.data ?? null, error: r.error ?? null };
    },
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
        gte: filtro("gte"),
        order: filtro("order"),
        single: terminal,
        maybeSingle: terminal,
        then: (ok: (v: unknown) => unknown) => terminal().then(ok),
      };
      return cadeia;
    },
  }),
}));

import {
  alertasDeMonitoramento,
  criarExercicio,
  criarLinkPrograma,
  criarPrograma,
  encerrarPrograma,
  listarExercicios,
  programasDoPaciente,
} from "@/app/(app)/exercicios/acoes";

const EX = "10000000-0000-4000-8000-000000000001";
const ops = (t: string, o: string) => estado.ops.filter((x) => x.tabela === t && x.op === o);
const form = (campos: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(campos)) f.set(k, v);
  return f;
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-09T15:00:00Z"));
  estado.fila = {};
  estado.ops = [];
  estado.rpc = [];
  estado.chamadas = [];
});
afterEach(() => vi.useRealTimers());

describe("criarExercicio", () => {
  const base = { nome: "Ponte", regiao: "Quadril", objetivo: "forca", nivel: "iniciante", video: "https://youtu.be/dQw4w9WgXcQ" };
  it("grava na organização com o ID do vídeo e volta para a biblioteca", async () => {
    await expect(criarExercicio(form(base))).rejects.toThrow("REDIRECT:/exercicios");
    expect(ops("exercicios", "insert")[0].args[0]).toMatchObject({ org_id: "org1", nome: "Ponte", youtube_id: "dQw4w9WgXcQ" });
  });
  it("vídeo que já está na biblioteca (23505) explica o motivo em vez de erro genérico", async () => {
    estado.fila.exercicios = [{ error: { code: "23505" } }];
    const r = await criarExercicio(form(base));
    expect(r).toEqual({ ok: false, erros: { video: "Este vídeo já está na biblioteca." } });
  });
  it("devolve os erros por campo e não grava", async () => {
    const r = await criarExercicio(form({ ...base, nome: "" }));
    expect(!r.ok && Object.keys(r.erros)).toEqual(["nome"]);
    const v = await criarExercicio(form({ ...base, video: "https://evil.com/x" }));
    expect(!v.ok && Object.keys(v.erros)).toEqual(["video"]);
    expect(ops("exercicios", "insert")).toHaveLength(0);
  });
});

describe("listarExercicios", () => {
  it("lista só os ativos da organização", async () => {
    estado.fila.exercicios = [{ data: [{ id: EX, nome: "Ponte" }] }];
    expect(await listarExercicios()).toHaveLength(1);
    const f = ops("exercicios", "select")[0].filtros;
    expect(f).toContainEqual(["eq", "org_id", "org1"]);
    expect(f).toContainEqual(["eq", "ativo", true]);
  });
});

describe("criarPrograma", () => {
  const entrada = { nome: "Fase 1", inicio: "2026-12-01", dias_semana: [1, 3], itens: [{ exercicio_id: EX, series: 3, repeticoes: 10 }] };
  it("cria programa e itens numa única chamada ao banco", async () => {
    estado.rpc = [{ data: "g1" }];
    expect(await criarPrograma("p1", entrada)).toEqual({ ok: true, id: "g1" });
    expect(estado.chamadas[0].nome).toBe("criar_programa");
    expect(estado.chamadas[0].args).toMatchObject({ p_org: "org1", p_paciente: "p1", p_nome: "Fase 1", p_inicio: "2026-12-01", p_fim: null, p_dias: [1, 3] });
    expect((estado.chamadas[0].args.p_itens as unknown[]).length).toBe(1);
  });
  it("entrada inválida não chama o banco; erro do banco vira mensagem geral", async () => {
    expect((await criarPrograma("p1", { ...entrada, itens: [] })).ok).toBe(false);
    expect(estado.chamadas).toHaveLength(0);
    estado.rpc = [{ error: { code: "42501" } }];
    expect(await criarPrograma("p1", entrada)).toEqual({ ok: false, erros: { _form: "Não foi possível salvar. Tente novamente." } });
  });
});

describe("programasDoPaciente e encerrarPrograma", () => {
  it("consulta por organização e paciente", async () => {
    estado.fila.programas = [{ data: [] }];
    await programasDoPaciente("p1");
    const f = ops("programas", "select")[0].filtros;
    expect(f).toContainEqual(["eq", "org_id", "org1"]);
    expect(f).toContainEqual(["eq", "paciente_id", "p1"]);
  });
  it("encerrar desativa o programa da organização e grava o fim em hoje (a adesão não cai depois)", async () => {
    estado.fila.programas = [{ data: { inicio: "2026-11-01", fim: null } }];
    await encerrarPrograma("g1");
    const u = ops("programas", "update")[0];
    expect(u.args[0]).toEqual({ ativo: false, fim: "2026-12-09" });
    expect(u.filtros).toContainEqual(["eq", "id", "g1"]);
    expect(u.filtros).toContainEqual(["eq", "org_id", "org1"]);
  });
});

describe("encerrarPrograma: o fim", () => {
  it("mantém um fim que já era anterior a hoje", async () => {
    estado.fila.programas = [{ data: { inicio: "2026-11-01", fim: "2026-11-20" } }];
    await encerrarPrograma("g1");
    expect(ops("programas", "update")[0].args[0]).toEqual({ ativo: false, fim: "2026-11-20" });
  });
  it("programa que ainda não começou termina no próprio início (o fim nunca vem antes)", async () => {
    estado.fila.programas = [{ data: { inicio: "2026-12-20", fim: null } }];
    await encerrarPrograma("g1");
    expect(ops("programas", "update")[0].args[0]).toEqual({ ativo: false, fim: "2026-12-20" });
  });
  it("programa inexistente não grava nada", async () => {
    estado.fila.programas = [{ data: null }];
    await encerrarPrograma("g1");
    expect(ops("programas", "update")).toHaveLength(0);
  });
});

describe("criarLinkPrograma", () => {
  it("só para programa ativo da organização; grava o hash e devolve /p/<token>", async () => {
    estado.fila.programas = [{ data: { id: "g1" } }];
    const r = await criarLinkPrograma("g1");
    expect(r.ok).toBe(true);
    const link = ops("links_publicos", "insert")[0].args[0] as Record<string, unknown>;
    expect(link).toMatchObject({ org_id: "org1", tipo: "p", alvo_id: "g1" });
    expect(link.token_hash).toMatch(/^[0-9a-f]{64}$/);
    const token = r.ok ? r.caminho.replace("/p/", "") : "";
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(JSON.stringify(link)).not.toContain(token);
    const f = ops("programas", "select")[0].filtros;
    expect(f).toContainEqual(["eq", "ativo", true]);
    expect(f).toContainEqual(["eq", "org_id", "org1"]);
  });
  it("programa inexistente, encerrado ou de outra organização não gera link", async () => {
    estado.fila.programas = [{ data: null }];
    expect((await criarLinkPrograma("x")).ok).toBe(false);
    expect(ops("links_publicos", "insert")).toHaveLength(0);
  });
});

describe("alertasDeMonitoramento", () => {
  it("avisa quem está há 7 dias sem registrar e quem teve a dor subindo", async () => {
    const programa = (id: string, nome: string, registros: { data: string; dor: number | null }[]) => ({
      id,
      paciente_id: `p-${id}`,
      inicio: "2026-11-01",
      fim: null,
      dias_semana: [1, 3, 5],
      pacientes: { nome },
      registros_execucao: registros,
    });
    estado.fila.programas = [
      {
        data: [
          programa("a", "Maria", [{ data: "2026-11-20", dor: 3 }]),
          programa("b", "João", [{ data: "2026-12-01", dor: 2 }, { data: "2026-12-08", dor: 6 }, { data: "2026-12-09", dor: 6 }]),
          programa("c", "Ana", [{ data: "2026-12-08", dor: 2 }]),
        ],
      },
    ];
    expect(await alertasDeMonitoramento()).toEqual([
      { programaId: "a", pacienteId: "p-a", paciente: "Maria", tipo: "sem_registro" },
      { programaId: "b", pacienteId: "p-b", paciente: "João", tipo: "dor_subiu" },
    ]);
    const f = ops("programas", "select")[0].filtros;
    expect(f).toContainEqual(["eq", "ativo", true]);
    expect(f).toContainEqual(["eq", "org_id", "org1"]);
  });

  it("não alerta sobre paciente arquivado", async () => {
    estado.fila.programas = [{ data: [] }];
    await alertasDeMonitoramento();
    const o = ops("programas", "select")[0];
    expect(o.filtros).toContainEqual(["eq", "pacientes.ativo", true]);
  });
});
