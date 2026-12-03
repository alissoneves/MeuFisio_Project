import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type Resp = { data?: unknown; error?: { code?: string } | null };
const estado = vi.hoisted(() => ({
  fila: {} as Record<string, Resp[]>,
  filtros: [] as unknown[][],
  rpc: [] as Resp[],
  chamadas: [] as { nome: string; args: Record<string, unknown> }[],
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/admin", () => ({
  criarClienteAdmin: () => ({
    rpc: async (nome: string, args: Record<string, unknown>) => {
      estado.chamadas.push({ nome, args });
      const r = estado.rpc.shift() ?? { data: null, error: null };
      return { data: r.data ?? null, error: r.error ?? null };
    },
    from: (tabela: string) => {
      const terminal = async () => {
        const r = estado.fila[tabela]?.shift() ?? { data: null, error: null };
        return { data: r.data ?? null, error: r.error ?? null };
      };
      const filtro = (nome: string) => (...a: unknown[]) => {
        estado.filtros.push([tabela, nome, ...a]);
        return cadeia;
      };
      const cadeia: Record<string, unknown> = {
        select: () => cadeia,
        eq: filtro("eq"),
        order: filtro("order"),
        maybeSingle: terminal,
        then: (ok: (v: unknown) => unknown) => terminal().then(ok),
      };
      return cadeia;
    },
  }),
}));

import { buscarPrograma, registrarExecucao } from "@/lib/programa-servidor";

// 2026-12-09 é quarta-feira; 12h em São Paulo.
const AGORA = new Date("2026-12-09T15:00:00Z");
const futuro = () => new Date(Date.now() + 86_400_000).toISOString();
const link = (expira = futuro()) => ({ data: { alvo_id: "g1", org_id: "org1", expira_em: expira } });
const programa = (extra: Record<string, unknown> = {}) => ({
  data: {
    id: "g1",
    org_id: "org1",
    nome: "Fase 1",
    inicio: "2026-12-01",
    fim: null,
    dias_semana: [1, 3, 5],
    ativo: true,
    pacientes: { nome: "Lourdes Pereira", ativo: true },
    programa_itens: [
      { id: "i2", ordem: 1, series: null, repeticoes: null, tempo_seg: 30, carga: null, observacao: null, exercicios: { nome: "Prancha", instrucoes: null, cuidados: null, youtube_id: null } },
      { id: "i1", ordem: 0, series: 3, repeticoes: 10, tempo_seg: null, carga: "2 kg", observacao: "devagar", exercicios: { nome: "Ponte", instrucoes: "Suba o quadril", cuidados: "Sem dor", youtube_id: "dQw4w9WgXcQ" } },
    ],
    registros_execucao: [],
    ...extra,
  },
});

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(AGORA);
  estado.fila = {};
  estado.filtros = [];
  estado.rpc = [];
  estado.chamadas = [];
});
afterEach(() => vi.useRealTimers());

describe("buscarPrograma", () => {
  it("em dia de treino devolve os exercícios na ordem, com o primeiro nome só", async () => {
    estado.fila.links_publicos = [link()];
    estado.fila.programas = [programa()];
    const r = await buscarPrograma("tok");
    expect(r).not.toBeNull();
    expect(r!.primeiroNome).toBe("Lourdes");
    expect(r!.diaDeTreino).toBe(true);
    expect(r!.itens.map((i) => i.nome)).toEqual(["Ponte", "Prancha"]);
    expect(r!.itens[0]).toMatchObject({ id: "i1", series: 3, repeticoes: 10, carga: "2 kg", youtube_id: "dQw4w9WgXcQ" });
    expect(JSON.stringify(r)).not.toContain("Pereira");
    expect(estado.filtros).toContainEqual(["links_publicos", "eq", "tipo", "p"]);
  });

  it("em dia de descanso não manda exercícios", async () => {
    vi.setSystemTime(new Date("2026-12-10T15:00:00Z")); // quinta
    estado.fila.links_publicos = [link()];
    estado.fila.programas = [programa()];
    const r = await buscarPrograma("tok");
    expect(r!.diaDeTreino).toBe(false);
    expect(r!.itens).toEqual([]);
  });

  it("pede ao banco só o registro de hoje, não o histórico inteiro", async () => {
    estado.fila.links_publicos = [link()];
    estado.fila.programas = [programa()];
    await buscarPrograma("tok");
    expect(estado.filtros).toContainEqual(["programas", "eq", "registros_execucao.data", "2026-12-09"]);
  });

  it("programa que começa no futuro informa quando começa, sem mandar exercícios", async () => {
    estado.fila.links_publicos = [link()];
    estado.fila.programas = [programa({ inicio: "2026-12-14" })];
    const r = await buscarPrograma("tok");
    expect(r!.comecaEm).toBe("2026-12-14");
    expect(r!.diaDeTreino).toBe(false);
    expect(r!.itens).toEqual([]);
  });

  it("programa em andamento não tem data de começo", async () => {
    estado.fila.links_publicos = [link()];
    estado.fila.programas = [programa()];
    expect((await buscarPrograma("tok"))!.comecaEm).toBeNull();
  });

  it("traz o registro de hoje para o paciente ver o que já marcou", async () => {
    estado.fila.links_publicos = [link()];
    estado.fila.programas = [programa({ registros_execucao: [{ data: "2026-12-09", itens_feitos: ["i1"], dor: 4, comentario: "ok" }] })];
    const r = await buscarPrograma("tok");
    expect(r!.registroHoje).toEqual({ itens_feitos: ["i1"], dor: 4, comentario: "ok" });
  });

  it.each([
    ["link inexistente", { links_publicos: [{ data: null }] }],
    ["link expirado", { links_publicos: [link(new Date(Date.now() - 1000).toISOString())] }],
    ["programa encerrado", { links_publicos: [link()], programas: [programa({ ativo: false })] }],
    ["programa já terminou", { links_publicos: [link()], programas: [programa({ fim: "2026-12-08" })] }],
    ["paciente arquivado", { links_publicos: [link()], programas: [programa({ pacientes: { nome: "Lourdes Pereira", ativo: false } })] }],
    ["programa de outra organização", { links_publicos: [link()], programas: [programa({ org_id: "outra" })] }],
  ])("%s: nega sem revelar nada", async (_n, fila) => {
    estado.fila = fila as Record<string, Resp[]>;
    expect(await buscarPrograma("tok")).toBeNull();
  });
});

describe("registrarExecucao", () => {
  const abrir = () => {
    estado.fila.links_publicos = [link()];
    estado.fila.programas = [programa()];
    estado.rpc = [{ data: null }];
  };

  it("grava o dia de hoje pela função do banco, com dor e comentário normalizados", async () => {
    abrir();
    expect(await registrarExecucao("tok", ["i1"], 4, "  doeu pouco  ")).toBe("ok");
    expect(estado.chamadas[0].nome).toBe("registrar_execucao");
    expect(estado.chamadas[0].args).toEqual({
      p_programa: "g1",
      p_org: "org1",
      p_data: "2026-12-09",
      p_itens: ["i1"],
      p_dor: 4,
      p_comentario: "doeu pouco",
    });
  });

  it("recusa dor fora de 0 a 10, item que não é do programa e dia de descanso", async () => {
    abrir();
    expect(await registrarExecucao("tok", ["i1"], 11, null)).toBe("invalido");
    expect(await registrarExecucao("tok", ["i1"], 2.5, null)).toBe("invalido");
    abrir();
    expect(await registrarExecucao("tok", ["outro"], 3, null)).toBe("invalido");
    vi.setSystemTime(new Date("2026-12-10T15:00:00Z"));
    abrir();
    expect(await registrarExecucao("tok", ["i1"], 3, null)).toBe("invalido");
    expect(estado.chamadas).toHaveLength(0);
  });

  it("dor e comentário são opcionais; comentário longo é recusado", async () => {
    abrir();
    expect(await registrarExecucao("tok", ["i1"], null, null)).toBe("ok");
    expect(estado.chamadas[0].args).toMatchObject({ p_dor: null, p_comentario: null, p_itens: ["i1"] });
    abrir();
    expect(await registrarExecucao("tok", [], 5, null)).toBe("ok");
    abrir();
    expect(await registrarExecucao("tok", [], null, "x".repeat(501))).toBe("invalido");
  });

  it("salvar o dia sem nenhum exercício marcado e sem dor não conta como registro", async () => {
    abrir();
    expect(await registrarExecucao("tok", [], null, "só um comentário")).toBe("invalido");
    expect(estado.chamadas).toHaveLength(0);
  });

  it("erro do banco devolve inválido", async () => {
    abrir();
    estado.rpc = [{ error: { code: "P0001" } }];
    expect(await registrarExecucao("tok", ["i1"], 3, null)).toBe("invalido");
  });
});
