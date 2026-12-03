// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

type Resp = { data?: unknown; error?: unknown };
const estado = vi.hoisted(() => ({
  org: { id: "org1" } as unknown,
  fila: {} as Record<string, Resp[]>,
  consultas: [] as { tabela: string; selecao: string; filtros: unknown[][] }[],
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/organizacao", () => ({
  organizacaoAtual: async () => estado.org,
  exigirOrganizacao: async () => ({ id: "org1", nome: "Fisio", segmento: "domiciliar" }),
}));
vi.mock("@/lib/supabase/servidor", () => ({
  criarClienteServidor: async () => ({
    from: (tabela: string) => {
      const c = { tabela, selecao: "", filtros: [] as unknown[][] };
      estado.consultas.push(c);
      const terminal = async () => {
        const r = estado.fila[tabela]?.shift();
        return { data: r?.data ?? null, error: r?.error ?? null };
      };
      const cadeia: Record<string, unknown> = {
        select: (s: string) => ((c.selecao = s), cadeia),
        eq: (...a: unknown[]) => (c.filtros.push(["eq", ...a]), cadeia),
        maybeSingle: terminal,
        then: (ok: (v: unknown) => unknown) => terminal().then(ok),
      };
      return cadeia;
    },
  }),
}));

import { GET } from "@/app/(app)/pacientes/[id]/exportar/route";
import { exportarPaciente } from "@/app/(app)/pacientes/[id]/exportar/dados";

const ctx = { params: Promise.resolve({ id: "p1" }) };

beforeEach(() => {
  estado.org = { id: "org1" };
  estado.fila = {};
  estado.consultas = [];
});

describe("exportarPaciente", () => {
  it("junta a ficha e tudo do paciente, sempre filtrando organização e paciente", async () => {
    estado.fila.pacientes = [{ data: { id: "p1", nome: "Lourdes" } }];
    estado.fila.evolucoes = [{ data: [{ id: "e1", adendos: [{ id: "a1" }] }] }];
    estado.fila.lancamentos = [{ data: [{ id: "l1" }] }];
    const r = await exportarPaciente("p1");
    expect(r).toMatchObject({ versao: 1, paciente: { nome: "Lourdes" }, evolucoes: [{ id: "e1", adendos: [{ id: "a1" }] }], lancamentos: [{ id: "l1" }], atendimentos: [] });
    for (const t of ["atendimentos", "evolucoes", "avaliacoes", "questionarios_enviados", "anexos", "fichas_preenchidas", "reenvios_programados", "exercicios_paciente", "programas", "turma_alunos", "pacotes", "lancamentos", "mensagens_enviadas"]) {
      const c = estado.consultas.find((x) => x.tabela === t)!;
      expect(c.filtros).toContainEqual(["eq", "org_id", "org1"]);
      expect(c.filtros).toContainEqual(["eq", "paciente_id", "p1"]);
    }
    expect(estado.consultas.find((x) => x.tabela === "pacientes")!.filtros).toContainEqual(["eq", "org_id", "org1"]);
  });

  it("paciente inexistente ou de outra organização devolve null sem consultar o resto", async () => {
    estado.fila.pacientes = [{ data: null }];
    expect(await exportarPaciente("x")).toBeNull();
    expect(estado.consultas).toHaveLength(1);
  });
});

describe("exportação incompleta", () => {
  it("se uma consulta falha, não entrega um arquivo que parece completo", async () => {
    estado.fila.pacientes = [{ data: { id: "p1", nome: "Lourdes" } }];
    estado.fila.evolucoes = [{ error: { code: "XX000" } }];
    await expect(exportarPaciente("p1")).rejects.toThrow(/evolucoes/);
  });
  it("a rota responde 500 em vez de um JSON incompleto", async () => {
    estado.fila.pacientes = [{ data: { id: "p1", nome: "Lourdes" } }];
    estado.fila.avaliacoes = [{ error: { code: "XX000" } }];
    const r = await GET(new Request("http://x"), ctx);
    expect(r.status).toBe(500);
    expect((await r.json()).erro).toMatch(/exportar/i);
  });
});

describe("GET /pacientes/[id]/exportar", () => {
  it("sem login, 401", async () => {
    estado.org = null;
    expect((await GET(new Request("http://x"), ctx)).status).toBe(401);
  });
  it("paciente inexistente, 404", async () => {
    estado.fila.pacientes = [{ data: null }];
    expect((await GET(new Request("http://x"), ctx)).status).toBe(404);
  });
  it("devolve o JSON como anexo, sem cache", async () => {
    estado.fila.pacientes = [{ data: { id: "p1", nome: "Lourdes" } }];
    const r = await GET(new Request("http://x"), ctx);
    expect(r.status).toBe(200);
    expect(r.headers.get("content-disposition")).toBe('attachment; filename="meufisio-paciente-p1.json"');
    expect(r.headers.get("cache-control")).toBe("no-store");
    expect((await r.json()).paciente.nome).toBe("Lourdes");
  });
});
