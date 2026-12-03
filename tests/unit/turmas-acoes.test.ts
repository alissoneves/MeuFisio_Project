import { beforeEach, describe, expect, it, vi } from "vitest";

type Linha = Record<string, unknown>;
type Op = { tabela: string; op: string; args: unknown[]; filtros: unknown[][] };

const estado = vi.hoisted(() => ({
  segmento: "pilates" as string,
  unico: {} as Record<string, Linha | null>,
  lista: {} as Record<string, Linha[]>,
  erro: {} as Record<string, { code?: string } | null>,
  ops: [] as Op[],
}));

vi.mock("next/navigation", () => ({
  redirect: (destino: string) => {
    throw new Error(`REDIRECT:${destino}`);
  },
}));
vi.mock("@/lib/organizacao", () => ({
  exigirOrganizacao: async () => ({ id: "org1", nome: "Estudio", segmento: estado.segmento }),
}));
vi.mock("@/lib/supabase/servidor", () => ({
  criarClienteServidor: async () => ({
    from: (tabela: string) => {
      const filtros: unknown[][] = [];
      let atual: Op | null = null;
      const marcar = (op: string) => (...args: unknown[]) => {
        atual = { tabela, op, args, filtros };
        estado.ops.push(atual);
        return cadeia;
      };
      const filtro = (nome: string) => (...args: unknown[]) => {
        filtros.push([nome, ...args]);
        return cadeia;
      };
      const resposta = () => ({
        data: atual && ["insert", "upsert"].includes(atual.op)
          ? ((atual.args[0] as Linha[]) ?? []).map?.((_, i) => ({ id: `novo${i}` })) ?? [{ id: "novo" }]
          : (estado.lista[tabela] ?? []),
        error: estado.erro[tabela] ?? null,
      });
      const cadeia: Record<string, unknown> = {
        select: (...a: unknown[]) => {
          if (!atual) marcar("select")(...a);
          return cadeia;
        },
        insert: marcar("insert"),
        upsert: marcar("upsert"),
        update: marcar("update"),
        eq: filtro("eq"),
        in: filtro("in"),
        is: filtro("is"),
        gte: filtro("gte"),
        lt: filtro("lt"),
        order: filtro("order"),
        single: async () => ({ data: { id: "t1" }, error: estado.erro[tabela] ?? null }),
        maybeSingle: async () => ({ data: estado.unico[tabela] ?? null, error: null }),
        then: (ok: (v: unknown) => unknown) => ok(resposta()),
      };
      return cadeia;
    },
  }),
}));

import {
  adicionarAluno,
  arquivarTurma,
  aulasDaTurmaNoMes,
  criarTurma,
  editarTurma,
  gerarAulasDoMes,
  listarTurmas,
  obterTurma,
  reativarTurma,
  removerAluno,
} from "@/app/(app)/turmas/acoes";

const TURMA = { id: "t1", org_id: "org1", dia_semana: 2, hora: "18:00", duracao_min: 50, capacidade: 3, ativa: true, profissional_id: "u1" };

function formulario(campos: Record<string, string>) {
  const f = new FormData();
  Object.entries(campos).forEach(([k, v]) => f.set(k, v));
  return f;
}

const ops = (tabela: string, op: string) => estado.ops.filter((o) => o.tabela === tabela && o.op === op);

beforeEach(() => {
  vi.useRealTimers();
  estado.segmento = "pilates";
  estado.unico = { turmas: { ...TURMA } };
  estado.lista = { turma_alunos: [{ paciente_id: "p1" }, { paciente_id: "p2" }] };
  estado.erro = {};
  estado.ops.length = 0;
});

describe("só no Pilates", () => {
  it("fora do segmento pilates as ações recusam e não gravam", async () => {
    estado.segmento = "clinica";
    const r = await criarTurma(formulario({ nome: "X", dia_semana: "2", hora: "18:00", capacidade: "4" }));
    expect(r).toEqual({ ok: false, erros: { _form: "Turmas existem só no Pilates." } });
    expect(await gerarAulasDoMes("t1", "2026-12")).toEqual({ ok: false, erro: "Turmas existem só no Pilates." });
    expect(estado.ops).toHaveLength(0);
  });
});

describe("criarTurma", () => {
  it("valida e devolve erros por campo", async () => {
    const r = await criarTurma(formulario({ nome: "", dia_semana: "2", hora: "18:00", capacidade: "0" }));
    expect(r).toMatchObject({ ok: false, erros: { nome: "Informe o nome da turma.", capacidade: "Capacidade de 1 a 30 alunos." } });
    expect(estado.ops).toHaveLength(0);
  });

  it("grava na organização e vai para a turma", async () => {
    await expect(
      criarTurma(formulario({ nome: "Terça 18h", dia_semana: "2", hora: "18:00", capacidade: "6" })),
    ).rejects.toThrow("REDIRECT:/turmas/t1");
    expect(ops("turmas", "insert")[0].args[0]).toMatchObject({ org_id: "org1", nome: "Terça 18h", dia_semana: 2, capacidade: 6, duracao_min: 50 });
  });
});

describe("gerarAulasDoMes", () => {
  // 2026-12-01 é terça. "Agora" = 2026-12-10 12:00 em São Paulo: sobram as terças 15, 22 e 29.
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-10T15:00:00Z"));
  });

  it("cria uma aula por aluno ativo em cada terça futura e ignora as passadas", async () => {
    const r = await gerarAulasDoMes("t1", "2026-12");
    expect(r).toEqual({ ok: true, criadas: 6 });
    const [linhas, opcoes] = ops("atendimentos", "upsert")[0].args as [Linha[], Record<string, unknown>];
    expect(linhas).toHaveLength(6);
    expect(linhas[0]).toMatchObject({
      org_id: "org1",
      turma_id: "t1",
      paciente_id: "p1",
      tipo: "aula",
      local: "consultorio",
      status: "agendado",
      duracao_min: 50,
      profissional_id: "u1",
      inicio: "2026-12-15T21:00:00.000Z",
    });
    expect(linhas.map((l) => l.inicio)).not.toContain("2026-12-08T21:00:00.000Z");
    expect(opcoes).toEqual({ onConflict: "turma_id,paciente_id,inicio", ignoreDuplicates: true });
  });

  it("só considera alunos sem data de saída", async () => {
    await gerarAulasDoMes("t1", "2026-12");
    expect(ops("turma_alunos", "select")[0].filtros).toContainEqual(["is", "ate", null]);
  });

  it("recusa turma arquivada e mês inválido sem gravar", async () => {
    estado.unico.turmas = { ...TURMA, ativa: false };
    expect(await gerarAulasDoMes("t1", "2026-12")).toEqual({ ok: false, erro: "Turma arquivada." });
    estado.unico.turmas = { ...TURMA };
    expect(await gerarAulasDoMes("t1", "2026-13")).toEqual({ ok: false, erro: "Mês inválido." });
    expect(ops("atendimentos", "upsert")).toHaveLength(0);
  });

  it("não consulta conflito de horário: aulas em grupo convivem", async () => {
    await gerarAulasDoMes("t1", "2026-12");
    expect(estado.ops.some((o) => o.tabela === "atendimentos" && o.op === "select")).toBe(false);
  });

  it("sem alunos ou sem datas futuras não grava e diz zero", async () => {
    estado.lista.turma_alunos = [];
    expect(await gerarAulasDoMes("t1", "2026-12")).toEqual({ ok: true, criadas: 0 });
    expect(ops("atendimentos", "upsert")).toHaveLength(0);
  });

  it("aula que estoura a capacidade (reposições) é pulada e as outras são criadas", async () => {
    let chamadas = 0;
    estado.erro = {
      get atendimentos() {
        chamadas += 1;
        return chamadas === 1 ? { code: "P0001" } : null;
      },
    } as never;
    const r = await gerarAulasDoMes("t1", "2026-12");
    expect(r.ok).toBe(true);
    expect(ops("atendimentos", "upsert").length).toBeGreaterThan(1);
  });
});

describe("adicionarAluno", () => {
  it("grava o vínculo na organização", async () => {
    estado.lista.turma_alunos = [{ paciente_id: "p1" }];
    expect(await adicionarAluno("t1", "p9")).toEqual({ ok: true, id: "t1" });
    expect(ops("turma_alunos", "insert")[0].args[0]).toMatchObject({ org_id: "org1", turma_id: "t1", paciente_id: "p9" });
  });

  it("recusa aluno que já está na turma", async () => {
    const r = await adicionarAluno("t1", "p1");
    expect(r).toEqual({ ok: false, erros: { _form: "Esse aluno já está na turma." } });
    expect(ops("turma_alunos", "insert")).toHaveLength(0);
  });

  it("recusa quando os alunos fixos já ocupam toda a capacidade", async () => {
    estado.unico.turmas = { ...TURMA, capacidade: 2 };
    const r = await adicionarAluno("t1", "p9");
    expect(r).toEqual({ ok: false, erros: { _form: "A turma está cheia." } });
    expect(ops("turma_alunos", "insert")).toHaveLength(0);
  });
});

describe("aluno que volta e edição do horário", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-10T15:00:00Z"));
  });

  it("readicionar o aluno reativa só as aulas futuras canceladas que ainda batem com o horário da turma", async () => {
    estado.lista.turma_alunos = [{ paciente_id: "p1" }];
    estado.lista.atendimentos = [
      { id: "a1", inicio: "2026-12-15T21:00:00Z", duracao_min: 50 }, // terça 18:00 em São Paulo: bate
      { id: "a2", inicio: "2026-12-16T21:00:00Z", duracao_min: 50 }, // quarta: outro dia
      { id: "a3", inicio: "2026-12-22T22:00:00Z", duracao_min: 50 }, // terça 19:00: horário antigo
      { id: "a4", inicio: "2026-12-29T21:00:00Z", duracao_min: 60 }, // terça 18:00 mas outra duração
    ];
    await adicionarAluno("t1", "p9");
    const busca = ops("atendimentos", "select")[0];
    expect(busca.filtros).toContainEqual(["eq", "turma_id", "t1"]);
    expect(busca.filtros).toContainEqual(["eq", "paciente_id", "p9"]);
    expect(busca.filtros).toContainEqual(["eq", "status", "cancelado"]);
    expect(busca.filtros).toContainEqual(["gte", "inicio", "2026-12-10T15:00:00.000Z"]);
    expect(busca.filtros).toContainEqual(["is", "reposicao_de", null]);
    const atualizacoes = ops("atendimentos", "update");
    expect(atualizacoes).toHaveLength(1);
    expect(atualizacoes[0].args[0]).toEqual({ status: "agendado" });
    expect(atualizacoes[0].filtros).toContainEqual(["eq", "id", "a1"]);
    expect(atualizacoes[0].filtros).toContainEqual(["eq", "status", "cancelado"]);
  });

  it("mudar o horário da turma cancela as aulas futuras abertas para não dobrar", async () => {
    await editarTurma("t1", formulario({ nome: "Terça", dia_semana: "2", hora: "19:00", capacidade: "3" }));
    const c = ops("atendimentos", "update")[0];
    expect(c.args[0]).toEqual({ status: "cancelado" });
    expect(c.filtros).toContainEqual(["eq", "turma_id", "t1"]);
    expect(c.filtros).toContainEqual(["gte", "inicio", "2026-12-10T15:00:00.000Z"]);
    expect(c.filtros).toContainEqual(["in", "status", ["agendado", "confirmado"]]);
  });

  it("mudar só nome ou capacidade não mexe nas aulas", async () => {
    await editarTurma("t1", formulario({ nome: "Outro nome", dia_semana: "2", hora: "18:00", capacidade: "5" }));
    expect(ops("atendimentos", "update")).toHaveLength(0);
  });
});

describe("removerAluno", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-10T15:00:00Z"));
  });

  it("grava a data de saída e cancela só as aulas futuras ainda abertas desse aluno na turma", async () => {
    await removerAluno("t1", "p1");
    const saida = ops("turma_alunos", "update")[0];
    expect(saida.args[0]).toEqual({ ate: "2026-12-10" });
    expect(saida.filtros).toContainEqual(["eq", "turma_id", "t1"]);
    expect(saida.filtros).toContainEqual(["eq", "paciente_id", "p1"]);
    expect(saida.filtros).toContainEqual(["is", "ate", null]);
    const cancel = ops("atendimentos", "update")[0];
    expect(cancel.args[0]).toEqual({ status: "cancelado" });
    expect(cancel.filtros).toContainEqual(["eq", "turma_id", "t1"]);
    expect(cancel.filtros).toContainEqual(["eq", "paciente_id", "p1"]);
    expect(cancel.filtros).toContainEqual(["gte", "inicio", "2026-12-10T15:00:00.000Z"]);
    expect(cancel.filtros).toContainEqual(["in", "status", ["agendado", "confirmado"]]);
  });
});

describe("listagens e edição", () => {
  it("listarTurmas conta os alunos ativos de cada turma e esconde as arquivadas por padrão", async () => {
    estado.lista = {
      turmas: [{ id: "t1", nome: "Terça", dia_semana: 2, hora: "18:00", duracao_min: 50, capacidade: 3, ativa: true }],
      turma_alunos: [{ turma_id: "t1" }, { turma_id: "t1" }],
    };
    const r = await listarTurmas();
    expect(r).toEqual([expect.objectContaining({ id: "t1", alunos_ativos: 2 })]);
    expect(ops("turmas", "select")[0].filtros).toContainEqual(["eq", "ativa", true]);
    estado.ops.length = 0;
    await listarTurmas(true);
    expect(ops("turmas", "select")[0].filtros).not.toContainEqual(["eq", "ativa", true]);
  });

  it("obterTurma devolve a turma com os alunos ativos, ou nulo se não for da organização", async () => {
    estado.lista = { turma_alunos: [{ paciente_id: "p1", pacientes: { id: "p1", nome: "Lourdes" } }] };
    const r = await obterTurma("t1");
    expect(r?.alunos).toEqual([{ id: "p1", nome: "Lourdes" }]);
    expect(ops("turmas", "select")[0].filtros).toContainEqual(["eq", "org_id", "org1"]);
    estado.unico.turmas = null;
    expect(await obterTurma("t1")).toBeNull();
  });

  it("aulasDaTurmaNoMes agrupa por horário e não conta cancelados", async () => {
    estado.lista = {
      atendimentos: [
        { inicio: "2026-12-15T21:00:00Z", status: "agendado" },
        { inicio: "2026-12-15T21:00:00Z", status: "cancelado" },
        { inicio: "2026-12-15T21:00:00Z", status: "confirmado" },
        { inicio: "2026-12-22T21:00:00Z", status: "agendado" },
      ],
    };
    expect(await aulasDaTurmaNoMes("t1", "2026-12")).toEqual([
      { data: "2026-12-15", hora: "18:00", alunos: 2 },
      { data: "2026-12-22", hora: "18:00", alunos: 1 },
    ]);
    expect(await aulasDaTurmaNoMes("t1", "2026-13")).toEqual([]);
  });

  it("editarTurma valida e grava só na turma da organização", async () => {
    const f = formulario({ nome: "Quarta", dia_semana: "3", hora: "19:00", capacidade: "5" });
    expect(await editarTurma("t1", f)).toEqual({ ok: true, id: "t1" });
    const u = ops("turmas", "update")[0];
    expect(u.args[0]).toMatchObject({ nome: "Quarta", dia_semana: 3, capacidade: 5 });
    expect(u.filtros).toContainEqual(["eq", "org_id", "org1"]);
    const ruim = await editarTurma("t1", formulario({ nome: "", dia_semana: "3", hora: "19:00", capacidade: "5" }));
    expect(ruim).toMatchObject({ ok: false, erros: { nome: "Informe o nome da turma." } });
  });

  it("arquivar e reativar mudam só o campo ativa", async () => {
    await arquivarTurma("t1");
    await reativarTurma("t1");
    expect(ops("turmas", "update").map((o) => o.args[0])).toEqual([{ ativa: false }, { ativa: true }]);
  });
});
