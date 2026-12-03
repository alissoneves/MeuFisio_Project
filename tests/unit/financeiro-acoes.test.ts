import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type Resp = { data?: unknown; error?: { code?: string } | null };
type Op = { tabela: string; op: string; args: unknown[]; filtros: unknown[][] };

const estado = vi.hoisted(() => ({
  fila: {} as Record<string, Resp[]>,
  ops: [] as Op[],
  registrar: vi.fn(),
}));

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: (destino: string) => {
    throw new Error(`REDIRECT:${destino}`);
  },
}));
vi.mock("@/app/(app)/agenda/acoes", () => ({ registrarMensagem: estado.registrar }));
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
      const terminal = async () => {
        const r = proxima();
        return { data: r.data ?? null, error: r.error ?? null };
      };
      const cadeia: Record<string, unknown> = {
        select: (...a: unknown[]) => {
          if (op.op === "select") op.args = a;
          return cadeia;
        },
        insert: (v: unknown) => {
          op.op = "insert";
          op.args = [v];
          return cadeia;
        },
        update: (v: unknown) => {
          op.op = "update";
          op.args = [v];
          return cadeia;
        },
        eq: filtro("eq"),
        is: filtro("is"),
        not: filtro("not"),
        or: filtro("or"),
        in: filtro("in"),
        gte: filtro("gte"),
        lt: filtro("lt"),
        order: filtro("order"),
        limit: filtro("limit"),
        range: filtro("range"),
        single: terminal,
        maybeSingle: terminal,
        then: (ok: (v: unknown) => unknown) => terminal().then(ok),
      };
      return cadeia;
    },
  }),
}));

import {
  aReceberPorPaciente,
  cancelarLancamento,
  categorias,
  criarLancamento,
  desativarPacote,
  desfazerPagamento,
  financeiroDoAtendimento,
  lancamentosDoPeriodo,
  marcarPago,
  pacotesDoPaciente,
  previstosDoMes,
  registrarCobranca,
  venderPacote,
} from "@/app/(app)/financeiro/acoes";

const PACIENTE = "11111111-1111-4111-8111-111111111111";

function formulario(campos: Record<string, string>) {
  const f = new FormData();
  Object.entries(campos).forEach(([k, v]) => f.set(k, v));
  return f;
}
const ops = (tabela: string, op: string) => estado.ops.filter((o) => o.tabela === tabela && o.op === op);

beforeEach(() => {
  estado.fila = {};
  estado.ops.length = 0;
  estado.registrar.mockReset();
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-10T15:00:00Z")); // 12h em São Paulo
});
afterEach(() => vi.useRealTimers());

describe("criarLancamento", () => {
  it("devolve os erros por campo sem gravar", async () => {
    const r = await criarLancamento(formulario({ tipo: "receita", descricao: "", valor: "0", vencimento: "2026-12-05" }));
    expect(r).toMatchObject({ ok: false, erros: { descricao: "Informe a descrição.", valor: "Informe um valor maior que zero." } });
    expect(estado.ops).toHaveLength(0);
  });

  it("grava na organização, com o valor em número, e vai para o financeiro", async () => {
    await expect(
      criarLancamento(
        formulario({ tipo: "despesa", descricao: "Gasolina", valor: "85,50", vencimento: "2026-12-05", pago: "on", pago_em: "2026-12-05", forma: "pix", org_id: "outra" }),
      ),
    ).rejects.toThrow("REDIRECT:/financeiro");
    expect(ops("lancamentos", "insert")[0].args[0]).toEqual({
      org_id: "org1",
      tipo: "despesa",
      descricao: "Gasolina",
      valor: 85.5,
      vencimento: "2026-12-05",
      categoria_id: null,
      pago_em: "2026-12-05",
      forma: "pix",
    });
  });

  it("erro do banco vira mensagem geral", async () => {
    estado.fila.lancamentos = [{ error: { code: "42501" } }];
    const r = await criarLancamento(formulario({ tipo: "receita", descricao: "x", valor: "10", vencimento: "2026-12-05" }));
    expect(r).toEqual({ ok: false, erros: { _form: "Não foi possível salvar. Tente novamente." } });
  });
});

describe("pagamento e cancelamento", () => {
  it("marcarPago exige forma válida e data válida, sem gravar quando erra", async () => {
    expect(await marcarPago("l1", formulario({ forma: "bitcoin", pago_em: "2026-12-06" }))).toMatchObject({
      ok: false,
      erros: { forma: "Escolha a forma de pagamento." },
    });
    expect(await marcarPago("l1", formulario({ forma: "pix", pago_em: "2026-02-30" }))).toMatchObject({
      ok: false,
      erros: { pago_em: "Informe a data do pagamento." },
    });
    expect(estado.ops).toHaveLength(0);
  });

  it("marcarPago grava só a data e a forma, dentro da organização e sem tocar nos cancelados", async () => {
    estado.fila.lancamentos = [{ data: [{ id: "l1" }] }];
    expect(await marcarPago("l1", formulario({ forma: "pix", pago_em: "2026-12-06" }))).toEqual({ ok: true, id: "l1" });
    const u = ops("lancamentos", "update")[0];
    expect(u.args[0]).toEqual({ pago_em: "2026-12-06", forma: "pix" });
    expect(u.filtros).toContainEqual(["eq", "id", "l1"]);
    expect(u.filtros).toContainEqual(["eq", "org_id", "org1"]);
    expect(u.filtros).toContainEqual(["is", "cancelado_em", null]);
  });

  it("marcarPago não finge sucesso: lançamento cancelado/inexistente ou erro do banco viram mensagem", async () => {
    estado.fila.lancamentos = [{ data: [] }];
    expect(await marcarPago("l1", formulario({ forma: "pix", pago_em: "2026-12-06" }))).toEqual({
      ok: false,
      erros: { _form: "Lançamento não encontrado ou já cancelado." },
    });
    estado.fila.lancamentos = [{ error: { code: "XX000" } }];
    expect(await marcarPago("l1", formulario({ forma: "pix", pago_em: "2026-12-06" }))).toMatchObject({ ok: false });
  });

  it("desfazer e cancelar devolvem o erro em vez de ignorar", async () => {
    estado.fila.lancamentos = [{ error: { code: "XX000" } }, { data: [] }];
    expect(await desfazerPagamento("l1")).toEqual({ erro: "Não foi possível desfazer. Tente novamente." });
    expect(await cancelarLancamento("l2")).toEqual({ erro: "Lançamento não encontrado ou já cancelado." });
    estado.fila.lancamentos = [{ data: [{ id: "l1" }] }, { data: [{ id: "l2" }] }];
    expect(await desfazerPagamento("l1")).toBeUndefined();
    expect(await cancelarLancamento("l2")).toBeUndefined();
  });

  it("sem data informada, marcarPago usa hoje em São Paulo", async () => {
    estado.fila.lancamentos = [{ data: [{ id: "l1" }] }];
    await marcarPago("l1", formulario({ forma: "dinheiro" }));
    expect(ops("lancamentos", "update")[0].args[0]).toEqual({ pago_em: "2026-12-10", forma: "dinheiro" });
  });

  it("desfazerPagamento limpa data e forma; cancelar grava a data do cancelamento", async () => {
    estado.fila.lancamentos = [{ data: [{ id: "l1" }] }, { data: [{ id: "l2" }] }];
    await desfazerPagamento("l1");
    await cancelarLancamento("l2");
    const [a, b] = ops("lancamentos", "update");
    expect(a.args[0]).toEqual({ pago_em: null, forma: null });
    expect(b.args[0]).toEqual({ cancelado_em: "2026-12-10T15:00:00.000Z" });
    expect(b.filtros).toContainEqual(["eq", "org_id", "org1"]);
  });
});

describe("venderPacote", () => {
  const base = { nome: "Pacote 10", sessoes_total: "10", valor: "100", parcelas: "3", pago: "on", forma: "pix" };

  function cenario() {
    estado.fila.pacientes = [{ data: { id: PACIENTE } }];
    estado.fila.categorias = [{ data: { id: "cat-pacotes" } }];
    estado.fila.pacotes = [{ data: { id: "k1" } }];
    estado.fila.lancamentos = [{}];
  }

  it("valida sem gravar", async () => {
    const r = await venderPacote(PACIENTE, formulario({ ...base, sessoes_total: "0" }));
    expect(r).toMatchObject({ ok: false, erros: { sessoes_total: "De 1 a 200 sessões." } });
    expect(estado.ops).toHaveLength(0);
  });

  it("recusa paciente que não é da organização", async () => {
    estado.fila.pacientes = [{ data: null }];
    expect(await venderPacote(PACIENTE, formulario(base))).toEqual({ ok: false, erros: { _form: "Paciente não encontrado." } });
    expect(ops("pacotes", "insert")).toHaveLength(0);
  });

  it("cria o pacote e as parcelas com a soma exata, pagando só a primeira", async () => {
    cenario();
    await expect(venderPacote(PACIENTE, formulario(base))).rejects.toThrow(`REDIRECT:/pacientes/${PACIENTE}?aba=financeiro`);
    expect(ops("pacotes", "insert")[0].args[0]).toEqual({
      org_id: "org1",
      paciente_id: PACIENTE,
      nome: "Pacote 10",
      sessoes_total: 10,
      valor: 100,
    });
    const linhas = ops("lancamentos", "insert")[0].args[0] as Record<string, unknown>[];
    expect(linhas.map((l) => l.valor)).toEqual([33.34, 33.33, 33.33]);
    expect(linhas.map((l) => l.vencimento)).toEqual(["2026-12-10", "2027-01-10", "2027-02-10"]);
    expect(linhas.map((l) => l.pago_em)).toEqual(["2026-12-10", null, null]);
    expect(linhas.map((l) => l.forma)).toEqual(["pix", null, null]);
    expect(linhas.every((l) => l.pacote_id === "k1" && l.paciente_id === PACIENTE && l.categoria_id === "cat-pacotes" && l.tipo === "receita" && l.org_id === "org1")).toBe(true);
    expect(linhas.map((l) => l.descricao)).toEqual(["Pacote 10 (1/3)", "Pacote 10 (2/3)", "Pacote 10 (3/3)"]);
  });

  it("à vista, uma receita com o nome do pacote; sem marcar pago, fica em aberto", async () => {
    cenario();
    await expect(venderPacote(PACIENTE, formulario({ nome: "Pacote 10", sessoes_total: "10", valor: "800", parcelas: "1" }))).rejects.toThrow("REDIRECT");
    const linhas = ops("lancamentos", "insert")[0].args[0] as Record<string, unknown>[];
    expect(linhas).toHaveLength(1);
    expect(linhas[0]).toMatchObject({ descricao: "Pacote 10", valor: 800, pago_em: null, forma: null });
  });

  it("pacote de valor zero não gera lançamento", async () => {
    cenario();
    await expect(venderPacote(PACIENTE, formulario({ nome: "Cortesia", sessoes_total: "3", valor: "0" }))).rejects.toThrow("REDIRECT");
    expect(ops("lancamentos", "insert")).toHaveLength(0);
  });

  it("se as parcelas falham, desativa o pacote para não ficar um pacote sem cobrança", async () => {
    cenario();
    estado.fila.lancamentos = [{ error: { code: "XX000" } }];
    const r = await venderPacote(PACIENTE, formulario(base));
    expect(r).toEqual({ ok: false, erros: { _form: "Não foi possível salvar. Tente novamente." } });
    const u = ops("pacotes", "update")[0];
    expect(u.args[0]).toEqual({ ativo: false });
    expect(u.filtros).toContainEqual(["eq", "id", "k1"]);
  });
});

describe("consultas", () => {
  it("lancamentosDoPeriodo recusa datas inválidas e filtra pela organização e pelo período", async () => {
    expect(await lancamentosDoPeriodo("abc", "2026-12-31")).toEqual([]);
    expect(estado.ops).toHaveLength(0);
    estado.fila.lancamentos = [
      {
        data: [
          { id: "l1", tipo: "receita", descricao: "x", valor: "120.50", vencimento: "2026-12-01", pago_em: null, forma: null, cancelado_em: null, categorias: { nome: "Atendimentos" }, pacientes: { nome: "Lourdes" } },
        ],
      },
    ];
    const r = await lancamentosDoPeriodo("2026-12-01", "2026-12-31");
    expect(r).toEqual([
      { id: "l1", tipo: "receita", descricao: "x", valor: 120.5, vencimento: "2026-12-01", pago_em: null, forma: null, cancelado_em: null, categoria: "Atendimentos", paciente: "Lourdes" },
    ]);
    const o = ops("lancamentos", "select")[0];
    expect(o.filtros).toContainEqual(["eq", "org_id", "org1"]);
    const ou = o.filtros.find((f) => f[0] === "or");
    expect(String(ou![1])).toContain("vencimento.gte.2026-12-01");
    expect(String(ou![1])).toContain("pago_em.lte.2026-12-31");
  });

  it("lancamentosDoPeriodo pagina de 1000 em 1000 para não truncar os mais recentes", async () => {
    const linha = (id: string) => ({ id, tipo: "receita", descricao: "x", valor: "1", vencimento: "2026-12-01", pago_em: null, forma: null, cancelado_em: null });
    estado.fila.lancamentos = [
      { data: Array.from({ length: 1000 }, (_, i) => linha(`a${i}`)) },
      { data: [linha("z1"), linha("z2")] },
    ];
    const r = await lancamentosDoPeriodo("2026-12-01", "2026-12-31");
    expect(r).toHaveLength(1002);
    const consultas = ops("lancamentos", "select");
    expect(consultas).toHaveLength(2);
    expect(consultas[0].filtros).toContainEqual(["range", 0, 999]);
    expect(consultas[1].filtros).toContainEqual(["range", 1000, 1999]);
    expect(consultas[0].filtros).toContainEqual(["order", "id"]);
  });

  it("lancamentosDoPeriodo falha em vez de devolver totais incompletos quando a leitura dá erro", async () => {
    estado.fila.lancamentos = [{ error: { code: "XX000" } }];
    await expect(lancamentosDoPeriodo("2026-12-01", "2026-12-31")).rejects.toThrow("Falha ao ler os lançamentos.");
  });

  it("aReceberPorPaciente pagina de 1000 em 1000 e falha se a leitura der erro", async () => {
    const linha = (id: string) => ({
      id, tipo: "receita", descricao: "x", valor: "1", vencimento: "2000-01-01", pago_em: null, forma: null, cancelado_em: null,
      paciente_id: "p1", pacientes: { id: "p1", nome: "Nome", telefone: null },
    });
    estado.fila.lancamentos = [{ data: Array.from({ length: 1000 }, (_, i) => linha(`a${i}`)) }, { data: [linha("z1")] }];
    const [p1] = await aReceberPorPaciente();
    expect(p1.total).toBe(1001);
    const consultas = ops("lancamentos", "select");
    expect(consultas[1].filtros).toContainEqual(["range", 1000, 1999]);
    estado.fila.lancamentos = [{ error: { code: "XX000" } }];
    await expect(aReceberPorPaciente()).rejects.toThrow("Falha ao ler os lançamentos.");
  });

  it("aReceberPorPaciente separa o vencido (até hoje) do que ainda vai vencer", async () => {
    const linha = (id: string, valor: string, vencimento: string) => ({
      id, tipo: "receita", descricao: "Pacote", valor, vencimento, pago_em: null, forma: null, cancelado_em: null,
      paciente_id: "p1", pacientes: { id: "p1", nome: "Nome", telefone: null },
    });
    estado.fila.lancamentos = [{ data: [linha("a", "100", "2000-01-01"), linha("b", "100", "2999-12-31")] }];
    const [p1] = await aReceberPorPaciente();
    expect(p1.total).toBe(200);
    expect(p1.vencido).toBe(100);
  });

  it("aReceberPorPaciente agrupa, soma sem erro de centavos e marca o atraso", async () => {
    const linha = (id: string, paciente: string, valor: string, vencimento: string) => ({
      id, tipo: "receita", descricao: "Atendimento", valor, vencimento, pago_em: null, forma: null, cancelado_em: null,
      paciente_id: paciente, pacientes: { id: paciente, nome: `Nome ${paciente}`, telefone: "5511987654321" },
    });
    estado.fila.lancamentos = [
      { data: [linha("a", "p1", "0.10", "2026-12-05"), linha("b", "p1", "0.20", "2026-12-20"), linha("c", "p2", "50", "2026-12-20")] },
    ];
    const r = await aReceberPorPaciente();
    const p1 = r.find((x) => x.paciente_id === "p1")!;
    expect(p1.total).toBe(0.3);
    expect(p1.emAtraso).toBe(true);
    expect(p1.itens).toHaveLength(2);
    expect(r.find((x) => x.paciente_id === "p2")).toMatchObject({ total: 50, emAtraso: false, telefone: "5511987654321" });
    expect(r[0].paciente_id).toBe("p1"); // em atraso primeiro
    const o = ops("lancamentos", "select")[0];
    expect(o.filtros).toContainEqual(["eq", "tipo", "receita"]);
    expect(o.filtros).toContainEqual(["is", "pago_em", null]);
    expect(o.filtros).toContainEqual(["is", "cancelado_em", null]);
    expect(o.filtros).toContainEqual(["not", "paciente_id", "is", null]);
  });

  it("previstosDoMes devolve os agendados e confirmados futuros com valor, no dia certo de São Paulo", async () => {
    estado.fila.atendimentos = [
      { data: [{ inicio: "2026-12-12T02:30:00Z", valor: "120" }, { inicio: "2026-12-14T15:00:00Z", valor: "80.5" }] },
    ];
    expect(await previstosDoMes("2026-12")).toEqual([
      { data: "2026-12-11", valor: 120 }, // 23:30 de SP ainda é dia 11
      { data: "2026-12-14", valor: 80.5 },
    ]);
    const o = ops("atendimentos", "select")[0];
    expect(o.filtros).toContainEqual(["in", "status", ["agendado", "confirmado"]]);
    expect(o.filtros).toContainEqual(["not", "valor", "is", null]);
    expect(o.filtros.some((f) => f[0] === "gte" && f[1] === "inicio")).toBe(true);
  });

  it("categorias e pacotesDoPaciente consultam só a organização", async () => {
    estado.fila.categorias = [{ data: [{ id: "c1", nome: "Atendimentos", tipo: "receita" }] }];
    expect(await categorias()).toEqual([{ id: "c1", nome: "Atendimentos", tipo: "receita" }]);
    estado.fila.pacotes = [{ data: [{ id: "k1", nome: "P", sessoes_total: 10, sessoes_usadas: 3, valor: "800", ativo: true, criado_em: "2026-12-01T00:00:00Z" }] }];
    const p = await pacotesDoPaciente(PACIENTE);
    expect(p[0]).toMatchObject({ id: "k1", sessoes_total: 10, sessoes_usadas: 3, saldo: 7, valor: 800 });
    expect(ops("pacotes", "select")[0].filtros).toContainEqual(["eq", "paciente_id", PACIENTE]);
    expect(ops("pacotes", "select")[0].filtros).toContainEqual(["eq", "org_id", "org1"]);
  });
});

describe("registrarCobranca", () => {
  it("registra o toque em Cobrar no WhatsApp como mensagem do tipo cobrança, sem atendimento", async () => {
    await registrarCobranca(PACIENTE);
    expect(estado.registrar).toHaveBeenCalledWith(PACIENTE, null, "cobranca");
  });
});

describe("financeiroDoAtendimento", () => {
  it("devolve o valor lançado e o nome do pacote, sempre dentro da organização", async () => {
    estado.fila.lancamentos = [{ data: { valor: "120.00" } }];
    estado.fila.pacotes = [{ data: { nome: "Pacote 10" } }];
    expect(await financeiroDoAtendimento("at1", "k1")).toEqual({ lancamento: 120, pacote: "Pacote 10" });
    const l = ops("lancamentos", "select")[0];
    expect(l.filtros).toContainEqual(["eq", "atendimento_id", "at1"]);
    expect(l.filtros).toContainEqual(["eq", "org_id", "org1"]);
    expect(ops("pacotes", "select")[0].filtros).toContainEqual(["eq", "org_id", "org1"]);
  });

  it("sem lançamento e sem pacote, devolve nulos e não consulta pacote", async () => {
    estado.fila.lancamentos = [{ data: null }];
    expect(await financeiroDoAtendimento("at1", null)).toEqual({ lancamento: null, pacote: null });
    expect(ops("pacotes", "select")).toHaveLength(0);
  });
});

describe("desativarPacote", () => {
  it("desativa só o pacote da organização", async () => {
    await desativarPacote("k1");
    const u = ops("pacotes", "update")[0];
    expect(u.args[0]).toEqual({ ativo: false });
    expect(u.filtros).toContainEqual(["eq", "id", "k1"]);
    expect(u.filtros).toContainEqual(["eq", "org_id", "org1"]);
  });
});
