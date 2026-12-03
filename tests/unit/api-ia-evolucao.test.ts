import { beforeEach, describe, expect, it, vi } from "vitest";

type Resp = { data?: unknown; count?: number | null; error?: { code?: string } | null };
type Op = { tabela: string; op: string; args: unknown[]; filtros: unknown[][] };

const estado = vi.hoisted(() => ({
  org: { id: "org1", nome: "Fisio", segmento: "domiciliar" } as { id: string } | null,
  fila: {} as Record<string, Resp[]>,
  ops: [] as Op[],
  claude: vi.fn(),
  rpcs: [] as { nome: string; args: Record<string, unknown> }[],
  rpcFila: {} as Record<string, { data?: unknown; error?: unknown }[]>,
}));

vi.mock("@/lib/organizacao", () => ({ organizacaoAtual: async () => estado.org }));
vi.mock("@/lib/ia/cliente", () => ({ chamarClaude: estado.claude }));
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

import { POST } from "@/app/api/ia/evolucao/route";

const rpcs = (n: string) => estado.rpcs.filter((r) => r.nome === n);
const ATENDIMENTO = "20000000-0000-4000-8000-0000000000a1";
const SUGESTAO = { subjetivo: "Dor 5/10.", objetivo: "", avaliacao: "Melhora.", plano: "Manter.", dor: 5, condutas: ["TENS"] };

function pedir(corpo: unknown) {
  return POST(
    new Request("http://localhost/api/ia/evolucao", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: typeof corpo === "string" ? corpo : JSON.stringify(corpo),
    }),
  );
}

function cenarioFeliz() {
  estado.fila.atendimentos = [
    { data: { id: ATENDIMENTO, paciente_id: "p1", pacientes: { queixa_principal: "Lombalgia", diagnostico_clinico: "Hérnia L4-L5" } } },
  ];
  estado.fila.config_app = [{ data: { valor: 100 } }];
  estado.fila.evolucoes = [{ data: [{ subjetivo: "Dor 8/10", objetivo: "", avaliacao: "", plano: "Cinesio" }] }];
  estado.claude.mockResolvedValue({ texto: JSON.stringify(SUGESTAO), tokensEntrada: 900, tokensSaida: 300 });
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

describe("POST /api/ia/evolucao", () => {
  it("401 sem login", async () => {
    estado.org = null;
    expect((await pedir({ transcricao: "x", atendimentoId: ATENDIMENTO })).status).toBe(401);
  });

  it("400 para corpo inválido, transcrição vazia ou grande demais e id que não é uuid", async () => {
    expect((await pedir("{não é json")).status).toBe(400);
    expect((await pedir({ transcricao: "  ", atendimentoId: ATENDIMENTO })).status).toBe(400);
    expect((await pedir({ transcricao: "a".repeat(12001), atendimentoId: ATENDIMENTO })).status).toBe(400);
    expect((await pedir({ transcricao: "x", atendimentoId: "1" })).status).toBe(400);
    expect(estado.claude).not.toHaveBeenCalled();
  });

  it("404 para atendimento que não é da organização", async () => {
    estado.fila.atendimentos = [{ data: null }];
    expect((await pedir({ transcricao: "x", atendimentoId: ATENDIMENTO })).status).toBe(404);
    expect(estado.ops[0].filtros).toContainEqual(["eq", "org_id", "org1"]);
  });

  it("503 sem chave da IA, sem chamar o Claude", async () => {
    cenarioFeliz();
    delete process.env.ANTHROPIC_API_KEY;
    const r = await pedir({ transcricao: "x", atendimentoId: ATENDIMENTO });
    expect(r.status).toBe(503);
    expect(await r.json()).toEqual({ erro: "A IA não está configurada. Preencha à mão." });
    expect(estado.claude).not.toHaveBeenCalled();
  });

  it("429 quando o uso do mês alcança o limite, sem chamar o Claude", async () => {
    cenarioFeliz();
    estado.rpcFila.reservar_uso_ia = [{ data: null }];
    const r = await pedir({ transcricao: "x", atendimentoId: ATENDIMENTO });
    expect(r.status).toBe(429);
    expect(await r.json()).toEqual({ erro: "Limite mensal de IA atingido." });
    expect(estado.claude).not.toHaveBeenCalled();
  });

  it("sem limite configurado vale 100 e a contagem é do mês corrente da organização", async () => {
    cenarioFeliz();
    estado.fila.config_app = [{ data: null }];
    expect((await pedir({ transcricao: "x", atendimentoId: ATENDIMENTO })).status).toBe(200);
    const reserva = rpcs("reservar_uso_ia")[0].args;
    expect(reserva).toMatchObject({ p_org: "org1", p_tipo: "evolucao", p_limite: 100 });
    expect(String(reserva.p_desde)).toMatch(/-01T03:00:00\.000Z$/);
  });

  it("200 devolve a sugestão e registra o uso", async () => {
    cenarioFeliz();
    const r = await pedir({ transcricao: "paciente refere dor 5", atendimentoId: ATENDIMENTO });
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ sugestao: SUGESTAO });
    expect(rpcs("anotar_tokens_ia")[0].args).toEqual({ p_id: "uso1", p_entrada: 900, p_saida: 300 });
  });

  it("o prompt leva a transcrição, a queixa e a última evolução do banco, e nunca o nome do paciente", async () => {
    cenarioFeliz();
    await pedir({ transcricao: "paciente refere dor 5", atendimentoId: ATENDIMENTO });
    const { sistema, usuario } = estado.claude.mock.calls[0][0] as { sistema: string; usuario: string };
    expect(usuario).toContain("paciente refere dor 5");
    expect(usuario).toContain("Lombalgia");
    expect(usuario).toContain("Hérnia L4-L5");
    expect(usuario).toContain("Dor 8/10");
    expect(sistema + usuario).not.toMatch(/Lourdes|Pereira/);
    const busca = estado.ops.find((o) => o.tabela === "atendimentos")!;
    expect(String(busca.args[0])).not.toMatch(/\bnome\b|cpf|telefone|logradouro/);
  });

  it("a última evolução considerada é só a assinada deste paciente", async () => {
    cenarioFeliz();
    await pedir({ transcricao: "x", atendimentoId: ATENDIMENTO });
    const e = estado.ops.find((o) => o.tabela === "evolucoes")!;
    expect(e.filtros).toContainEqual(["eq", "paciente_id", "p1"]);
    expect(e.filtros).toContainEqual(["not", "assinada_em", "is", null]);
    expect(e.filtros).toContainEqual(["order", "assinada_em", { ascending: false }]);
  });

  it("503 quando a reserva da cota falha: não chama o Claude (falha fechada)", async () => {
    cenarioFeliz();
    estado.rpcFila.reservar_uso_ia = [{ data: null, error: { code: "XX000" } }];
    const r = await pedir({ transcricao: "x", atendimentoId: ATENDIMENTO });
    expect(r.status).toBe(503);
    expect(estado.claude).not.toHaveBeenCalled();
  });

  it("a reserva acontece antes de chamar o Claude (pedidos paralelos não furam o limite)", async () => {
    cenarioFeliz();
    const ordem: string[] = [];
    estado.claude.mockImplementation(async () => {
      ordem.push("claude");
      return { texto: JSON.stringify(SUGESTAO), tokensEntrada: 1, tokensSaida: 1 };
    });
    const original = estado.rpcs.push.bind(estado.rpcs);
    estado.rpcs.push = (...itens) => {
      ordem.push(itens[0].nome);
      return original(...itens);
    };
    await pedir({ transcricao: "x", atendimentoId: ATENDIMENTO });
    expect(ordem.slice(0, 2)).toEqual(["reservar_uso_ia", "claude"]);
  });

  it("502 quando a chamada ao Claude falha, sem anotar tokens", async () => {
    cenarioFeliz();
    estado.claude.mockRejectedValue(new Error("rede"));
    const r = await pedir({ transcricao: "x", atendimentoId: ATENDIMENTO });
    expect(r.status).toBe(502);
    expect(rpcs("anotar_tokens_ia")).toHaveLength(0);
  });

  it("502 quando a saída não é utilizável, mantendo a mensagem de que o ditado foi preservado", async () => {
    cenarioFeliz();
    estado.claude.mockResolvedValue({ texto: "Claro! Aqui está.", tokensEntrada: 10, tokensSaida: 5 });
    const r = await pedir({ transcricao: "x", atendimentoId: ATENDIMENTO });
    expect(r.status).toBe(502);
    expect(await r.json()).toEqual({ erro: "A IA não devolveu um texto utilizável. Seu ditado foi mantido." });
    // a chamada foi feita e custou: o uso conta mesmo assim
    expect(rpcs("anotar_tokens_ia")).toHaveLength(1);
  });
});
