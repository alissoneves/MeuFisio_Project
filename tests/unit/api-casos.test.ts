// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

type Linha = Record<string, unknown>;

// Cliente Supabase falso: `visiveis` = linhas que a RLS deixa o usuário ver;
// `ocultos` = ids de casos de outros usuários (existem, mas a RLS esconde).
const db = vi.hoisted(() => ({
  usuario: "u1" as string | null,
  visiveis: new Map<string, Record<string, unknown>>(),
  ocultos: new Set<string>(),
  rpc: [] as { fn: string; args: unknown }[],
  rpcResultado: [] as unknown[],
}));

vi.mock("@/lib/supabase/servidor", () => ({
  criarClienteServidor: async () => ({
    auth: { getUser: async () => ({ data: { user: db.usuario ? { id: db.usuario } : null } }) },
    rpc: async (fn: string, args: unknown) => {
      db.rpc.push({ fn, args });
      return { data: db.rpcResultado, error: null };
    },
    from: () => {
      let op: "select" | "update" | "insert" = "select";
      let valores: Linha = {};
      const filtros: ((l: Linha) => boolean)[] = [];
      const resolver = (): { data: Linha | null; error: { code: string } | null } => {
        if (op === "insert") {
          const id = valores.id as string;
          if (db.visiveis.has(id) || db.ocultos.has(id)) return { data: null, error: { code: "23505" } };
          const linha = { ...valores, numero: db.visiveis.size + 1 };
          db.visiveis.set(id, linha);
          return { data: linha, error: null };
        }
        const achada = [...db.visiveis.values()].find((l) => filtros.every((f) => f(l))) ?? null;
        if (op === "update" && achada) Object.assign(achada, valores);
        return { data: achada, error: null };
      };
      const b = {
        select: () => b,
        update: (v: Linha) => ((op = "update"), (valores = v), b),
        insert: (v: Linha) => ((op = "insert"), (valores = v), b),
        eq: (c: string, v: unknown) => (filtros.push((l) => l[c] === v), b),
        lte: (c: string, v: number) => (filtros.push((l) => (l[c] as number) <= v), b),
        lt: (c: string, v: number) => (filtros.push((l) => (l[c] as number) < v), b),
        maybeSingle: async () => resolver(),
        single: async () => resolver(),
      };
      return b;
    },
  }),
}));

import { GET, PUT } from "@/app/api/casos/[casoId]/route";
import { GET as GET_PARECIDOS } from "@/app/api/casos/parecidos/route";
import type { CasoLocal } from "@/lib/casos/tipos";

const ID = "11111111-1111-4111-8111-111111111111";

function caso(extra: Partial<CasoLocal> = {}): CasoLocal {
  return {
    id: ID,
    tipo: "investigacao",
    sexo: "M",
    idade: 40,
    queixa: "dor no ombro",
    regiaoId: "ombro",
    lado: "direito",
    diagnosticoId: null,
    estado: { regiaoId: "ombro", lado: "direito", respostas: {}, testes: {}, alertasVistos: [], encerrado: false },
    resultado: null,
    versaoConteudo: "abc123",
    status: "em_investigacao",
    principalId: null,
    hipoteseFinal: null,
    redFlag: false,
    anotacoes: "",
    revisao: 1,
    atualizadoEm: "2026-11-01T00:00:00.000Z",
    ...extra,
  };
}

function linhaServidor(extra: Linha = {}): Linha {
  return {
    id: ID,
    usuario_id: "u1",
    numero: 7,
    tipo: "investigacao",
    sexo: "M",
    idade: 40,
    queixa: "dor no ombro",
    regiao_id: "ombro",
    lado: "direito",
    diagnostico_id: null,
    estado: { regiaoId: "ombro", lado: "direito", respostas: {}, testes: {}, alertasVistos: [], encerrado: false },
    resultado: null,
    versao_conteudo: "abc123",
    status: "confirmado",
    principal_id: null,
    hipotese_final: "Tendinopatia do supraespinal",
    red_flag: false,
    anotacoes: "",
    revisao: 3,
    atualizado_em: "2026-11-02T00:00:00.000Z",
    criado_em: "2026-11-01T00:00:00.000Z",
    ...extra,
  };
}

function put(corpo: unknown, id = ID) {
  const req = new Request(`http://localhost/api/casos/${id}`, {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(corpo),
  });
  return PUT(req, { params: Promise.resolve({ casoId: id }) });
}

beforeEach(() => {
  db.usuario = "u1";
  db.visiveis.clear();
  db.ocultos.clear();
  db.rpc.length = 0;
  db.rpcResultado = [];
});

describe("PUT /api/casos/:id", () => {
  it("sem sessão → 401", async () => {
    db.usuario = null;
    const r = await put(caso());
    expect(r.status).toBe(401);
  });

  it("caso novo → 200 com numero", async () => {
    const r = await put(caso());
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ numero: 1 });
    expect(db.visiveis.get(ID)).toMatchObject({ usuario_id: "u1", revisao: 1, regiao_id: "ombro" });
  });

  it("revisao menor que a do servidor → 409 com atual e não grava", async () => {
    db.visiveis.set(ID, linhaServidor({ revisao: 3 }));
    const r = await put(caso({ revisao: 2, anotacoes: "versão velha" }));
    expect(r.status).toBe(409);
    const { atual } = await r.json();
    expect(atual).toMatchObject({ id: ID, revisao: 3, status: "confirmado", hipoteseFinal: "Tendinopatia do supraespinal" });
    expect(db.visiveis.get(ID)?.anotacoes).toBe("");
  });

  it("revisao igual à do servidor (outro aparelho ou edição no detalhe) → 409 e não grava", async () => {
    db.visiveis.set(ID, linhaServidor({ revisao: 3, anotacoes: "do laptop" }));
    const r = await put(caso({ revisao: 3, anotacoes: "do celular" }));
    expect(r.status).toBe(409);
    expect(db.visiveis.get(ID)?.anotacoes).toBe("do laptop");
  });

  it("revisao maior → grava com a revisao enviada", async () => {
    db.visiveis.set(ID, linhaServidor({ revisao: 3 }));
    const r = await put(caso({ revisao: 4, anotacoes: "nova" }));
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ numero: 7 });
    expect(db.visiveis.get(ID)).toMatchObject({ revisao: 4, anotacoes: "nova" });
  });

  it("idade 130 → 400", async () => {
    const r = await put(caso({ idade: 130 }));
    expect(r.status).toBe(400);
    expect(db.visiveis.size).toBe(0);
  });

  it("id do corpo diferente do da URL → 400", async () => {
    const r = await put(caso(), "22222222-2222-4222-8222-222222222222");
    expect(r.status).toBe(400);
  });

  it("caso de outro usuário → 404 (RLS)", async () => {
    db.ocultos.add(ID);
    const r = await put(caso({ revisao: 99 }));
    expect(r.status).toBe(404);
  });
});

describe("GET /api/casos/parecidos", () => {
  const get = (qs: string) => GET_PARECIDOS(new Request(`http://localhost/api/casos/parecidos?${qs}`));

  it("sem sessão → 401", async () => {
    db.usuario = null;
    expect((await get("texto=dor%20no%20ombro")).status).toBe(401);
  });

  it("texto com menos de 4 caracteres e sem regiao → vazio, sem RPC", async () => {
    const r = await get("texto=dor");
    expect(await r.json()).toEqual({ casos: [] });
    expect(db.rpc).toEqual([]);
  });

  it("chama casos_parecidos com os parâmetros", async () => {
    db.rpcResultado = [{ id: ID, numero: 7, pontuacao: 0.8 }];
    const r = await get(`texto=dor&regiao=ombro&principal=tendinopatia&excluir=${ID}`);
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ casos: [{ id: ID, numero: 7, pontuacao: 0.8 }] });
    expect(db.rpc).toEqual([
      {
        fn: "casos_parecidos",
        args: { p_texto: "dor", p_regiao: "ombro", p_principal: "tendinopatia", p_excluir: ID },
      },
    ]);
  });

  it("excluir inválido → 400", async () => {
    expect((await get("texto=dor%20no%20ombro&excluir=xyz")).status).toBe(400);
  });
});

describe("GET /api/casos/:id", () => {
  const get = (id = ID) =>
    GET(new Request(`http://localhost/api/casos/${id}`), { params: Promise.resolve({ casoId: id }) });

  it("sem sessão → 401", async () => {
    db.usuario = null;
    expect((await get()).status).toBe(401);
  });

  it("id inválido → 400", async () => {
    expect((await get("abc")).status).toBe(400);
  });

  it("caso visível → 200 com o caso em camelCase", async () => {
    db.visiveis.set(ID, linhaServidor());
    const r = await get();
    expect(r.status).toBe(200);
    const { caso: c } = await r.json();
    expect(c).toMatchObject({ id: ID, numero: 7, regiaoId: "ombro", revisao: 3, hipoteseFinal: "Tendinopatia do supraespinal" });
  });

  it("caso inexistente ou de outro usuário → 404", async () => {
    db.ocultos.add(ID);
    expect((await get()).status).toBe(404);
  });
});
