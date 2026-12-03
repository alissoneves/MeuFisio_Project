import { beforeEach, describe, expect, it, vi } from "vitest";

type Resp = { data?: unknown; error?: { code?: string } | null };
type Op = { tabela: string; op: string; args: unknown[]; filtros: unknown[][] };

const estado = vi.hoisted(() => ({ fila: {} as Record<string, Resp[]>, ops: [] as Op[] }));

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/organizacao", () => ({ exigirOrganizacao: async () => ({ id: "org1", nome: "Fisio", segmento: "domiciliar" }) }));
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
        eq: filtro("eq"),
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
  arquivarModelo,
  atualizarModelo,
  criarModelo,
  fichasDoPaciente,
  listarModelos,
  preencherFicha,
} from "@/app/(app)/mais/fichas/acoes";

const ops = (t: string, o: string) => estado.ops.filter((x) => x.tabela === t && x.op === o);
const MODELO = "10000000-0000-4000-8000-0000000000d1";
const PAC = "10000000-0000-4000-8000-0000000000a1";
const entrada = { nome: "Medidas", campos: [{ rotulo: "Flexão", tipo: "numero", unidade: "graus" }, { rotulo: "Dor", tipo: "nota" }] };
const modeloNoBanco = { id: MODELO, nome: "Medidas", campos: [{ id: "c1", rotulo: "Flexão", tipo: "numero", unidade: "graus" }, { id: "c2", rotulo: "Dor", tipo: "nota" }] };

beforeEach(() => {
  estado.fila = {};
  estado.ops = [];
});

describe("modelos", () => {
  it("criarModelo valida e grava na organização com ids gerados", async () => {
    estado.fila["modelos_ficha.insert"] = [{ data: { id: MODELO } }];
    expect(await criarModelo(entrada)).toEqual({ ok: true, id: MODELO });
    expect(ops("modelos_ficha", "insert")[0].args[0]).toMatchObject({ org_id: "org1", nome: "Medidas", campos: [{ id: expect.stringMatching(/^c[a-z0-9]+$/) }, { id: expect.stringMatching(/^c[a-z0-9]+$/) }] });
  });

  it("criarModelo inválido não consulta o banco", async () => {
    const r = await criarModelo({ nome: "", campos: [] });
    expect(r.ok).toBe(false);
    expect(estado.ops).toHaveLength(0);
  });

  it("atualizar ou arquivar um modelo que não existe (ou é de outra organização) não devolve sucesso", async () => {
    estado.fila["modelos_ficha.update"] = [{ data: [] }, { data: [] }];
    expect(await atualizarModelo(MODELO, entrada)).toEqual({ ok: false, erros: { _form: "Ficha não encontrada." } });
    expect(await arquivarModelo(MODELO, false)).toEqual({ ok: false, erros: { _form: "Ficha não encontrada." } });
  });

  it("atualizarModelo mexe só em modelos_ficha, nunca nas fichas já preenchidas", async () => {
    estado.fila["modelos_ficha.update"] = [{ data: [{ id: MODELO }] }];
    const r = await atualizarModelo(MODELO, entrada);
    expect(r.ok).toBe(true);
    expect(ops("modelos_ficha", "update")[0].filtros).toEqual(expect.arrayContaining([["eq", "id", MODELO], ["eq", "org_id", "org1"]]));
    expect(estado.ops.some((o) => o.tabela === "fichas_preenchidas")).toBe(false);
  });

  it("arquivarModelo troca o ativo; listarModelos esconde os arquivados por padrão", async () => {
    estado.fila["modelos_ficha.update"] = [{ data: [{ id: MODELO }] }];
    await arquivarModelo(MODELO, false);
    expect(ops("modelos_ficha", "update")[0].args[0]).toEqual({ ativo: false });
    estado.fila["modelos_ficha.select"] = [{ data: [modeloNoBanco] }, { data: [modeloNoBanco] }];
    await listarModelos();
    await listarModelos(true);
    const [a, b] = ops("modelos_ficha", "select");
    expect(a.filtros).toContainEqual(["eq", "ativo", true]);
    expect(b.filtros.some((f) => f[1] === "ativo")).toBe(false);
  });
});

describe("preencherFicha", () => {
  function cenario() {
    estado.fila["modelos_ficha.select"] = [{ data: modeloNoBanco }];
    estado.fila["pacientes.select"] = [{ data: { id: PAC, ativo: true } }];
    estado.fila["fichas_preenchidas.insert"] = [{ data: { id: "f1" } }];
  }

  it("grava a cópia dos campos (não o modelo vivo) com o nome do modelo", async () => {
    cenario();
    const r = await preencherFicha(PAC, MODELO, { c1: "110", c2: "4" });
    expect(r).toEqual({ ok: true, id: "f1" });
    expect(ops("fichas_preenchidas", "insert")[0].args[0]).toEqual({
      org_id: "org1",
      paciente_id: PAC,
      modelo_id: MODELO,
      nome_modelo: "Medidas",
      campos: [
        { rotulo: "Flexão", tipo: "numero", unidade: "graus", valor: 110 },
        { rotulo: "Dor", tipo: "nota", valor: 4 },
      ],
    });
  });

  it("só considera modelo ativo da organização", async () => {
    cenario();
    await preencherFicha(PAC, MODELO, { c1: "1" });
    const f = ops("modelos_ficha", "select")[0].filtros;
    expect(f).toEqual(expect.arrayContaining([["eq", "id", MODELO], ["eq", "org_id", "org1"], ["eq", "ativo", true]]));
  });

  it("modelo arquivado ou inexistente é recusado", async () => {
    estado.fila["modelos_ficha.select"] = [{ data: null }];
    estado.fila["pacientes.select"] = [{ data: { id: PAC, ativo: true } }];
    const r = await preencherFicha(PAC, MODELO, { c1: "1" });
    expect(r).toEqual({ ok: false, erros: { _form: "Ficha não encontrada." } });
    expect(ops("fichas_preenchidas", "insert")).toHaveLength(0);
  });

  it("paciente arquivado ou de outra organização é recusado", async () => {
    estado.fila["modelos_ficha.select"] = [{ data: modeloNoBanco }, { data: modeloNoBanco }];
    estado.fila["pacientes.select"] = [{ data: { id: PAC, ativo: false } }, { data: null }];
    expect((await preencherFicha(PAC, MODELO, { c1: "1" })).ok).toBe(false);
    expect((await preencherFicha(PAC, MODELO, { c1: "1" })).ok).toBe(false);
    expect(ops("fichas_preenchidas", "insert")).toHaveLength(0);
  });

  it("valor inválido devolve o erro do campo e não grava", async () => {
    cenario();
    const r = await preencherFicha(PAC, MODELO, { c2: "11" });
    expect(r).toMatchObject({ ok: false, erros: { c2: expect.any(String) } });
    expect(ops("fichas_preenchidas", "insert")).toHaveLength(0);
  });

  it("erro do banco vira mensagem genérica", async () => {
    cenario();
    estado.fila["fichas_preenchidas.insert"] = [{ error: { code: "XX000" } }];
    expect(await preencherFicha(PAC, MODELO, { c1: "1" })).toEqual({ ok: false, erros: { _form: "Não foi possível salvar. Tente novamente." } });
  });
});

describe("fichasDoPaciente", () => {
  it("filtra por organização e paciente, mais recente primeiro", async () => {
    estado.fila["fichas_preenchidas.select"] = [{ data: [{ id: "f1", nome_modelo: "Medidas", campos: [], criado_em: "2026-12-03T10:00:00Z" }] }];
    const r = await fichasDoPaciente(PAC);
    expect(r).toHaveLength(1);
    const f = ops("fichas_preenchidas", "select")[0].filtros;
    expect(f).toEqual(expect.arrayContaining([["eq", "org_id", "org1"], ["eq", "paciente_id", PAC], ["order", "criado_em", { ascending: false }]]));
  });
});
