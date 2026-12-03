import { beforeEach, describe, expect, it, vi } from "vitest";

type Resp = { data?: unknown; error?: { code?: string } | null };
type Op = { tabela: string; op: string; args: unknown[]; filtros: unknown[][] };

const estado = vi.hoisted(() => ({
  fila: {} as Record<string, Resp[]>,
  ops: [] as Op[],
  busca: [] as unknown[],
}));

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/organizacao", () => ({ exigirOrganizacao: async () => ({ id: "org1", nome: "Fisio", segmento: "domiciliar" }) }));
vi.mock("@/lib/youtube-servidor", () => ({
  buscarVideos: async (...a: unknown[]) => {
    estado.busca.push(a);
    return estado.fila["youtube"]?.shift()?.data ?? { ok: true, videos: [] };
  },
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
        neq: filtro("neq"),
        in: filtro("in"),
        is: filtro("is"),
        order: filtro("order"),
        limit: filtro("limit"),
        single: terminal,
        maybeSingle: terminal,
        then: (ok: (v: unknown) => unknown) => terminal().then(ok),
      };
      return cadeia;
    },
  }),
}));

import {
  adicionarAoPaciente,
  adicionarDoYoutube,
  buscarNoYoutube,
  categoriasDaOrganizacao,
  criarCategoria,
  definirCategoriaDoExercicio,
  excluirCategoria,
  listarBiblioteca,
  pendentesDoPaciente,
  removerDaBiblioteca,
  removerDoPaciente,
  renomearCategoria,
} from "@/app/(app)/exercicios/biblioteca-acoes";

const ops = (t: string, o: string) => estado.ops.filter((x) => x.tabela === t && x.op === o);
const CAT = "10000000-0000-4000-8000-0000000000c1";
const EX = "10000000-0000-4000-8000-0000000000e1";
const PAC = "10000000-0000-4000-8000-0000000000a1";
const VIDEO = { youtubeId: "abcdefghijk", titulo: "Equilíbrio pós-AVC", canal: "Canal", duracaoSeg: 372, miniatura: "https://i.ytimg.com/x.jpg" };

beforeEach(() => {
  estado.fila = {};
  estado.ops = [];
  estado.busca = [];
});

describe("categoriasDaOrganizacao", () => {
  it("cria as cinco categorias iniciais só quando a organização não tem nenhuma", async () => {
    estado.fila["categorias_exercicio.select"] = [{ data: [] }];
    estado.fila["categorias_exercicio.insert"] = [{ data: [{ id: CAT, nome: "Neuro", termos: "t" }] }];
    estado.fila["exercicios.select"] = [{ data: [] }];
    await categoriasDaOrganizacao();
    const [lote] = ops("categorias_exercicio", "insert")[0].args as { org_id: string; nome: string }[][];
    expect(lote.map((c) => c.nome)).toEqual(["Neuro", "Ortopedia", "Respiratório", "Idoso", "Pilates"]);
    expect(lote.every((c) => c.org_id === "org1")).toBe(true);
  });

  it("duas primeiras cargas ao mesmo tempo: se o insert perde a corrida (23505), lê de novo", async () => {
    estado.fila["categorias_exercicio.select"] = [{ data: [] }, { data: [{ id: CAT, nome: "Neuro", termos: "t" }] }];
    estado.fila["categorias_exercicio.insert"] = [{ error: { code: "23505" } }];
    estado.fila["exercicios.select"] = [{ data: [] }];
    expect(await categoriasDaOrganizacao()).toEqual([{ id: CAT, nome: "Neuro", termos: "t", total: 0 }]);
  });

  it("já existindo categorias, não insere e conta os exercícios ativos de cada uma", async () => {
    estado.fila["categorias_exercicio.select"] = [{ data: [{ id: CAT, nome: "Neuro", termos: "t" }] }];
    estado.fila["exercicios.select"] = [{ data: [{ categoria_id: CAT }, { categoria_id: CAT }, { categoria_id: null }] }];
    const r = await categoriasDaOrganizacao();
    expect(ops("categorias_exercicio", "insert")).toHaveLength(0);
    expect(r).toEqual([{ id: CAT, nome: "Neuro", termos: "t", total: 2 }]);
  });
});

describe("categorias: criar, renomear, excluir", () => {
  it("nome duplicado é recusado ao criar e ao renomear", async () => {
    estado.fila["categorias_exercicio.insert"] = [{ error: { code: "23505" } }];
    expect(await criarCategoria("Neuro", "termos")).toEqual({ ok: false, erros: { nome: "Já existe uma categoria com esse nome." } });
    estado.fila["categorias_exercicio.update"] = [{ error: { code: "23505" } }];
    expect(await renomearCategoria(CAT, "Neuro")).toEqual({ ok: false, erros: { nome: "Já existe uma categoria com esse nome." } });
  });

  it("nome vazio é recusado sem consultar o banco", async () => {
    const r = await criarCategoria("   ", "termos");
    expect(r.ok).toBe(false);
    expect(estado.ops).toHaveLength(0);
  });

  it("excluir categoria com exercício ativo é recusado", async () => {
    estado.fila["exercicios.select"] = [{ data: [{ id: EX }] }];
    const r = await excluirCategoria(CAT);
    expect(r).toEqual({ ok: false, erros: { _form: "Esta categoria ainda tem exercícios. Mova ou remova antes de excluir." } });
    expect(ops("categorias_exercicio", "delete")).toHaveLength(0);
  });

  it("se a checagem de exercícios falhar, não exclui (falha fechada)", async () => {
    estado.fila["exercicios.select"] = [{ error: { code: "XX000" } }];
    const r = await excluirCategoria(CAT);
    expect(r.ok).toBe(false);
    expect(ops("categorias_exercicio", "delete")).toHaveLength(0);
    expect(ops("exercicios", "update")).toHaveLength(0);
  });

  it("excluir categoria vazia solta os exercícios inativos e apaga", async () => {
    estado.fila["exercicios.select"] = [{ data: [] }];
    const r = await excluirCategoria(CAT);
    expect(r.ok).toBe(true);
    expect(ops("exercicios", "update")[0].args[0]).toEqual({ categoria_id: null });
    expect(ops("exercicios", "update")[0].filtros).toContainEqual(["eq", "ativo", false]);
    expect(ops("categorias_exercicio", "delete")).toHaveLength(1);
  });
});

describe("buscarNoYoutube", () => {
  it("cruza os resultados com a biblioteca da organização", async () => {
    estado.fila["categorias_exercicio.select"] = [{ data: { termos: "termos neuro" } }];
    estado.fila["youtube"] = [{ data: { ok: true, videos: [VIDEO] } }];
    estado.fila["exercicios.select"] = [{ data: [{ id: EX, youtube_id: "abcdefghijk", categoria_id: null }] }];
    const r = await buscarNoYoutube(CAT, "equilíbrio");
    expect(estado.busca[0]).toEqual(["termos neuro", "equilíbrio"]);
    expect(r).toMatchObject({ ok: true, naBiblioteca: { abcdefghijk: { id: EX, categoriaId: null } } });
  });

  it("categoria inexistente não gasta cota", async () => {
    estado.fila["categorias_exercicio.select"] = [{ data: null }];
    const r = await buscarNoYoutube(CAT, "");
    expect(r).toMatchObject({ ok: false });
    expect(estado.busca).toHaveLength(0);
  });
});

describe("adicionarDoYoutube", () => {
  it("vídeo novo: insere com o nome cortado em 80 caracteres", async () => {
    estado.fila["exercicios.select"] = [{ data: [] }];
    estado.fila["exercicios.insert"] = [{ data: { id: EX } }];
    const r = await adicionarDoYoutube(CAT, { ...VIDEO, titulo: "T".repeat(100) });
    expect(r).toEqual({ ok: true, id: EX });
    const linha = ops("exercicios", "insert")[0].args[0] as Record<string, unknown>;
    expect(linha).toMatchObject({ org_id: "org1", youtube_id: "abcdefghijk", categoria_id: CAT, canal: "Canal", duracao_seg: 372 });
    expect((linha.nome as string).length).toBe(80);
  });

  it("título longo com emoji na posição do corte não gera caractere solto", async () => {
    estado.fila["exercicios.select"] = [{ data: [] }];
    estado.fila["exercicios.insert"] = [{ data: { id: EX } }];
    await adicionarDoYoutube(CAT, { ...VIDEO, titulo: `${"A".repeat(79)}😀resto` });
    const linha = ops("exercicios", "insert")[0].args[0] as { nome: string };
    expect(linha.nome).toBe(`${"A".repeat(79)}😀`);
  });

  it("vídeo ativo sem categoria: só define a categoria, sem duplicar", async () => {
    estado.fila["exercicios.select"] = [{ data: [{ id: EX, ativo: true, categoria_id: null }] }];
    const r = await adicionarDoYoutube(CAT, VIDEO);
    expect(r).toEqual({ ok: true, id: EX });
    expect(ops("exercicios", "insert")).toHaveLength(0);
    expect(ops("exercicios", "update")[0].args[0]).toEqual({ categoria_id: CAT });
  });

  it("vídeo inativo: reativa a linha antiga com a nova categoria", async () => {
    estado.fila["exercicios.select"] = [{ data: [{ id: EX, ativo: false, categoria_id: null }] }];
    const r = await adicionarDoYoutube(CAT, VIDEO);
    expect(r).toEqual({ ok: true, id: EX });
    expect(ops("exercicios", "insert")).toHaveLength(0);
    expect(ops("exercicios", "update")[0].args[0]).toEqual({ ativo: true, categoria_id: CAT });
  });

  it("id de vídeo inválido é recusado sem consultar", async () => {
    const r = await adicionarDoYoutube(CAT, { ...VIDEO, youtubeId: "curto" });
    expect(r.ok).toBe(false);
    expect(estado.ops).toHaveLength(0);
  });
});

describe("renomearCategoria e termos de busca", () => {
  it("categoria com os termos padrão ganha termos novos junto com o nome", async () => {
    estado.fila["categorias_exercicio.select"] = [{ data: { nome: "Neuro", termos: "exercícios fisioterapia Neuro" } }];
    await renomearCategoria(CAT, "Cardio");
    expect(ops("categorias_exercicio", "update")[0].args[0]).toEqual({ nome: "Cardio", termos: "exercícios fisioterapia Cardio" });
  });

  it("termos personalizados (ou das categorias iniciais) não são sobrescritos", async () => {
    estado.fila["categorias_exercicio.select"] = [{ data: { nome: "Neuro", termos: "exercícios fisioterapia neurológica" } }];
    await renomearCategoria(CAT, "Neurologia");
    expect(ops("categorias_exercicio", "update")[0].args[0]).toEqual({ nome: "Neurologia" });
  });
});

describe("removerDaBiblioteca", () => {
  it("se não conseguir limpar as listas dos pacientes, não esconde o exercício", async () => {
    estado.fila["exercicios_paciente.delete"] = [{ error: { code: "XX000" } }];
    const r = await removerDaBiblioteca(EX);
    expect(r.ok).toBe(false);
    expect(ops("exercicios", "update")).toHaveLength(0);
  });

  it("esconde o exercício e apaga as pendências, sem tocar nos programas", async () => {
    const r = await removerDaBiblioteca(EX);
    expect(r.ok).toBe(true);
    expect(ops("exercicios", "update")[0].args[0]).toEqual({ ativo: false });
    expect(ops("exercicios_paciente", "delete")[0].filtros).toContainEqual(["eq", "exercicio_id", EX]);
    expect(estado.ops.some((o) => o.tabela.startsWith("programa"))).toBe(false);
  });
});

describe("definirCategoriaDoExercicio e listarBiblioteca", () => {
  it("define e limpa a categoria", async () => {
    await definirCategoriaDoExercicio(EX, CAT);
    await definirCategoriaDoExercicio(EX, null);
    expect(ops("exercicios", "update").map((o) => o.args[0])).toEqual([{ categoria_id: CAT }, { categoria_id: null }]);
  });

  it("filtra por categoria, por 'sem' categoria ou traz tudo", async () => {
    await listarBiblioteca(CAT);
    await listarBiblioteca("sem");
    await listarBiblioteca(null);
    const [a, b, c] = ops("exercicios", "select");
    expect(a.filtros).toContainEqual(["eq", "categoria_id", CAT]);
    expect(b.filtros).toContainEqual(["is", "categoria_id", null]);
    expect([a, b, c].every((o) => o.filtros.some((f) => f[1] === "ativo" && f[2] === true))).toBe(true);
    expect(c.filtros.some((f) => f[1] === "categoria_id")).toBe(false);
  });
});

describe("lista do paciente", () => {
  it("adicionar a paciente arquivado é recusado", async () => {
    estado.fila["pacientes.select"] = [{ data: { id: PAC, ativo: false } }];
    const r = await adicionarAoPaciente(PAC, EX, "");
    expect(r.ok).toBe(false);
    expect(ops("exercicios_paciente", "insert")).toHaveLength(0);
  });

  it("paciente de outra organização (não encontrado) é recusado", async () => {
    estado.fila["pacientes.select"] = [{ data: null }];
    expect((await adicionarAoPaciente(PAC, EX, "")).ok).toBe(false);
  });

  it("adiciona com observação e org; repetido devolve a mensagem amigável", async () => {
    estado.fila["pacientes.select"] = [{ data: { id: PAC, ativo: true } }, { data: { id: PAC, ativo: true } }];
    estado.fila["exercicios.select"] = [{ data: { id: EX } }, { data: { id: EX } }];
    estado.fila["exercicios_paciente.insert"] = [{ data: { id: "p1" } }, { error: { code: "23505" } }];
    const ok = await adicionarAoPaciente(PAC, EX, " com apoio ");
    expect(ok).toEqual({ ok: true, id: "p1" });
    expect(ops("exercicios_paciente", "insert")[0].args[0]).toEqual({ org_id: "org1", paciente_id: PAC, exercicio_id: EX, observacao: "com apoio" });
    expect(await adicionarAoPaciente(PAC, EX, "")).toEqual({ ok: false, erros: { _form: "Este exercício já está na lista do paciente." } });
  });

  it("exercício escondido não pode ser adicionado", async () => {
    estado.fila["pacientes.select"] = [{ data: { id: PAC, ativo: true } }];
    estado.fila["exercicios.select"] = [{ data: null }];
    expect((await adicionarAoPaciente(PAC, EX, "")).ok).toBe(false);
  });

  it("pendentes do paciente e remover filtram por organização", async () => {
    estado.fila["exercicios_paciente.select"] = [
      { data: [{ id: "p1", exercicio_id: EX, observacao: "x", criado_em: "2026-12-03", exercicios: { nome: "Equilíbrio", youtube_id: "abcdefghijk" } }] },
    ];
    const r = await pendentesDoPaciente(PAC);
    expect(r).toEqual([{ id: "p1", exercicioId: EX, nome: "Equilíbrio", youtube_id: "abcdefghijk", observacao: "x", criado_em: "2026-12-03" }]);
    expect(ops("exercicios_paciente", "select")[0].filtros).toContainEqual(["eq", "org_id", "org1"]);
    await removerDoPaciente("p1");
    expect(ops("exercicios_paciente", "delete")[0].filtros).toContainEqual(["eq", "org_id", "org1"]);
  });
});
