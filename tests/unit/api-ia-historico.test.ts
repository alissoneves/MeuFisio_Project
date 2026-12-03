import { beforeEach, describe, expect, it, vi } from "vitest";

type Resp = { data?: unknown; count?: number | null; error?: { code?: string } | null };
type Op = { tabela: string; op: string; args: unknown[]; filtros: unknown[][] };

const estado = vi.hoisted(() => ({
  org: { id: "org1" } as { id: string } | null,
  fila: {} as Record<string, Resp[]>,
  ops: [] as Op[],
  claude: vi.fn(),
  rpcs: [] as { nome: string; args: Record<string, unknown> }[],
  rpcFila: {} as Record<string, { data?: unknown; error?: unknown }[]>,
}));

vi.mock("@/lib/organizacao", () => ({ organizacaoAtual: async () => estado.org }));
vi.mock("@/lib/ia/cliente", () => ({ chamarClaude: estado.claude }));
vi.mock("@/lib/escalas-servidor", () => ({
  obterEscala: async (id: string) => {
    if (id === "quebra") throw new Error("pacote ilegível");
    return id === "end_dor" ? { id, nome: "Escala de dor" } : null;
  },
}));
vi.mock("@/lib/supabase/servidor", () => ({
  criarClienteServidor: async () => ({
    rpc: async (nome: string, args: Record<string, unknown>) => {
      estado.rpcs.push({ nome, args });
      return estado.rpcFila[nome]?.shift() ?? { data: nome === "reservar_uso_ia" ? "uso1" : null, error: null };
    },
    from: (tabela: string) => {
      const filtros: unknown[][] = [];
      const op: Op = { tabela, op: "select", args: [], filtros };
      estado.ops.push(op);
      const proxima = (): Resp => estado.fila[tabela]?.shift() ?? { data: null, count: 0, error: null };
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
        gte: filtro("gte"),
        not: filtro("not"),
        order: filtro("order"),
        limit: filtro("limit"),
        maybeSingle: async () => {
          const r = proxima();
          return { data: r.data ?? null, error: r.error ?? null };
        },
        then: (ok: (v: unknown) => unknown) => {
          const r = proxima();
          return ok({ data: r.data ?? null, count: r.count ?? null, error: r.error ?? null });
        },
      };
      return cadeia;
    },
  }),
}));

import { POST } from "@/app/api/ia/historico/route";

const rpcs = (n: string) => estado.rpcs.filter((r) => r.nome === n);
const PACIENTE = "10000000-0000-4000-8000-0000000000a1";
const pedir = (corpo: unknown) =>
  POST(
    new Request("http://localhost/api/ia/historico", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: typeof corpo === "string" ? corpo : JSON.stringify(corpo),
    }),
  );
const ops = (t: string, o: string) => estado.ops.filter((x) => x.tabela === t && x.op === o);

function cenarioFeliz() {
  estado.fila.pacientes = [{ data: { id: PACIENTE, queixa_principal: "Lombalgia", diagnostico_clinico: "Hérnia L4-L5" } }];
  estado.fila.config_app = [{ data: { valor: 100 } }];
  estado.fila.evolucoes = [
    { data: [{ subjetivo: "Dor 8/10", objetivo: "", avaliacao: "Melhora", plano: "Cinesio", dor: 8, assinada_em: "2026-11-20T15:00:00Z" }] },
  ];
  estado.fila.avaliacoes = [{ data: [{ escala_id: "end_dor", total: 7, maximo: 10, criado_em: "2026-11-03T15:00:00Z" }] }];
  estado.claude.mockResolvedValue({ texto: "  Paciente em melhora.  ", tokensEntrada: 800, tokensSaida: 200 });
}

beforeEach(() => {
  estado.org = { id: "org1" };
  estado.fila = {};
  estado.rpcs.length = 0;
  estado.rpcFila = {};
  estado.ops.length = 0;
  estado.claude.mockReset();
  process.env.ANTHROPIC_API_KEY = "chave-de-teste";
});

describe("POST /api/ia/historico", () => {
  it("401 sem login, 400 com pedido inválido", async () => {
    estado.org = null;
    expect((await pedir({ pacienteId: PACIENTE, tipo: "resumo" })).status).toBe(401);
    estado.org = { id: "org1" };
    expect((await pedir("nao-json")).status).toBe(400);
    expect((await pedir({ pacienteId: "x", tipo: "resumo" })).status).toBe(400);
    expect((await pedir({ pacienteId: PACIENTE, tipo: "outro" })).status).toBe(400);
    expect(estado.claude).not.toHaveBeenCalled();
  });

  it("404 para paciente de outra organização, sem consultar a IA", async () => {
    estado.fila.pacientes = [{ data: null }];
    expect((await pedir({ pacienteId: PACIENTE, tipo: "resumo" })).status).toBe(404);
    expect(estado.claude).not.toHaveBeenCalled();
    expect(ops("pacientes", "select")[0].filtros).toContainEqual(["eq", "org_id", "org1"]);
  });

  it("503 sem chave de IA e 429 com a cota esgotada", async () => {
    cenarioFeliz();
    delete process.env.ANTHROPIC_API_KEY;
    expect((await pedir({ pacienteId: PACIENTE, tipo: "resumo" })).status).toBe(503);
    process.env.ANTHROPIC_API_KEY = "x";
    estado.fila.pacientes = [{ data: { id: PACIENTE, queixa_principal: null, diagnostico_clinico: null } }];
    estado.fila.config_app = [{ data: { valor: 2 } }];
    estado.fila.evolucoes = [{ data: [{ subjetivo: "x", objetivo: "", avaliacao: "", plano: "", dor: null, assinada_em: "2026-11-20T15:00:00Z" }] }];
    estado.fila.avaliacoes = [{ data: [] }];
    estado.rpcFila.reservar_uso_ia = [{ data: null }];
    expect((await pedir({ pacienteId: PACIENTE, tipo: "resumo" })).status).toBe(429);
    expect(rpcs("reservar_uso_ia")[0].args).toMatchObject({ p_org: "org1", p_tipo: "resumo", p_limite: 2 });
    expect(estado.claude).not.toHaveBeenCalled();
  });

  it("503 quando a reserva da cota falha: não chama o Claude", async () => {
    cenarioFeliz();
    estado.rpcFila.reservar_uso_ia = [{ data: null, error: { code: "XX000" } }];
    expect((await pedir({ pacienteId: PACIENTE, tipo: "resumo" })).status).toBe(503);
    expect(estado.claude).not.toHaveBeenCalled();
  });

  it("paciente sem nada registrado (422) não gasta a cota", async () => {
    estado.fila.pacientes = [{ data: { id: PACIENTE, queixa_principal: null, diagnostico_clinico: null } }];
    estado.fila.config_app = [{ data: { valor: 100 } }];
    estado.fila.evolucoes = [{ data: [] }];
    estado.fila.avaliacoes = [{ data: [] }];
    expect((await pedir({ pacienteId: PACIENTE, tipo: "plano" })).status).toBe(422);
    expect(rpcs("reservar_uso_ia")).toHaveLength(0);
  });

  it("422 quando o paciente ainda não tem nada registrado", async () => {
    estado.fila.pacientes = [{ data: { id: PACIENTE, queixa_principal: null, diagnostico_clinico: null } }];
    estado.fila.config_app = [{ data: { valor: 100 } }];
    estado.fila.evolucoes = [{ data: [] }];
    estado.fila.avaliacoes = [{ data: [] }];
    expect((await pedir({ pacienteId: PACIENTE, tipo: "plano" })).status).toBe(422);
    expect(estado.claude).not.toHaveBeenCalled();
  });

  it("devolve o texto sugerido, conta o uso com o tipo certo e manda só dados clínicos (sem nome)", async () => {
    cenarioFeliz();
    const r = await pedir({ pacienteId: PACIENTE, tipo: "plano" });
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ texto: "Paciente em melhora." });
    const enviado = estado.claude.mock.calls[0][0] as { sistema: string; usuario: string };
    expect(enviado.usuario).toContain("Lombalgia | Hérnia L4-L5");
    expect(enviado.usuario).toContain("Dor 8/10");
    expect(enviado.usuario).toContain("Escala de dor: 7/10");
    expect(rpcs("reservar_uso_ia")[0].args).toMatchObject({ p_org: "org1", p_tipo: "plano" });
    expect(rpcs("anotar_tokens_ia")[0].args).toEqual({ p_id: "uso1", p_entrada: 800, p_saida: 200 });
    const evo = ops("evolucoes", "select")[0].filtros;
    expect(evo).toContainEqual(["eq", "org_id", "org1"]);
    expect(evo).toContainEqual(["eq", "paciente_id", PACIENTE]);
    expect(evo).toContainEqual(["not", "assinada_em", "is", null]);
    expect(ops("pacientes", "select")[0].args[0]).not.toMatch(/\bnome\b|cpf|telefone|logradouro/);
  });

  it("se o conteúdo das escalas não carrega, ainda assim gera (mostra o id da escala)", async () => {
    cenarioFeliz();
    estado.fila.avaliacoes = [{ data: [{ escala_id: "quebra", total: 2, maximo: 4, criado_em: "2026-11-03T15:00:00Z" }] }];
    expect((await pedir({ pacienteId: PACIENTE, tipo: "resumo" })).status).toBe(200);
    expect((estado.claude.mock.calls[0][0] as { usuario: string }).usuario).toContain("quebra: 2/4");
  });

  it("502 quando a IA falha (não conta) ou devolve texto vazio (conta, pois custou)", async () => {
    cenarioFeliz();
    estado.claude.mockRejectedValue(new Error("x"));
    expect((await pedir({ pacienteId: PACIENTE, tipo: "resumo" })).status).toBe(502);
    expect(rpcs("anotar_tokens_ia")).toHaveLength(0);
    cenarioFeliz();
    estado.claude.mockResolvedValue({ texto: "   ", tokensEntrada: 10, tokensSaida: 0 });
    expect((await pedir({ pacienteId: PACIENTE, tipo: "resumo" })).status).toBe(502);
    expect(rpcs("anotar_tokens_ia")).toHaveLength(1);
  });
});
