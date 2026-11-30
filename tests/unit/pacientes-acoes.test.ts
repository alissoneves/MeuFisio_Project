import { beforeEach, describe, expect, it, vi } from "vitest";

type Filtro = [string, unknown];

const estado = vi.hoisted(() => ({
  segmento: "clinica" as "clinica" | "domiciliar",
  inseridos: [] as Record<string, unknown>[],
  atualizados: [] as { valores: Record<string, unknown>; filtros: [string, unknown][] }[],
  resposta: { data: null as unknown, error: null as unknown },
  consultas: [] as unknown[][],
}));

vi.mock("next/navigation", () => ({
  redirect: (destino: string) => {
    throw new Error(`REDIRECT:${destino}`);
  },
}));
vi.mock("@/lib/organizacao", () => ({
  exigirOrganizacao: async () => ({ id: "org1", nome: "Fisio", segmento: estado.segmento }),
}));
vi.mock("@/lib/supabase/servidor", () => ({
  criarClienteServidor: async () => ({
    from: () => {
      const registro = { valores: {} as Record<string, unknown>, filtros: [] as Filtro[] };
      const cadeia: Record<string, unknown> = {
        insert: (linha: Record<string, unknown>) => {
          estado.inseridos.push(linha);
          return cadeia;
        },
        update: (valores: Record<string, unknown>) => {
          registro.valores = valores;
          estado.atualizados.push(registro);
          return cadeia;
        },
        select: (...a: unknown[]) => {
          estado.consultas.push(["select", ...a]);
          return cadeia;
        },
        eq: (c: string, v: unknown) => {
          registro.filtros.push([c, v]);
          estado.consultas.push(["eq", c, v]);
          return cadeia;
        },
        or: (...a: unknown[]) => {
          estado.consultas.push(["or", ...a]);
          return cadeia;
        },
        ilike: (...a: unknown[]) => {
          estado.consultas.push(["ilike", ...a]);
          return cadeia;
        },
        order: (...a: unknown[]) => {
          estado.consultas.push(["order", ...a]);
          return cadeia;
        },
        limit: (...a: unknown[]) => {
          estado.consultas.push(["limit", ...a]);
          return cadeia;
        },
        single: async () => ({ data: { id: "p1" }, error: null }),
        maybeSingle: async () => estado.resposta,
        then: (ok: (v: unknown) => unknown) => ok(estado.resposta),
      };
      return cadeia;
    },
  }),
}));

import {
  arquivarPaciente,
  atualizarPaciente,
  buscarPacientes,
  criarPaciente,
  pacientesParaAgendar,
  obterPaciente,
  reativarPaciente,
} from "@/app/(app)/pacientes/acoes";

function formulario(campos: Record<string, string>) {
  const f = new FormData();
  Object.entries(campos).forEach(([k, v]) => f.set(k, v));
  return f;
}

beforeEach(() => {
  estado.segmento = "clinica";
  estado.inseridos.length = 0;
  estado.atualizados.length = 0;
  estado.consultas.length = 0;
  estado.resposta = { data: null, error: null };
});

describe("criarPaciente", () => {
  it("sem nome devolve o erro do campo e não grava", async () => {
    const r = await criarPaciente(formulario({ nome: "", consentimento: "on" }));
    expect(r).toEqual({ ok: false, erros: { nome: "Informe o nome." } });
    expect(estado.inseridos).toHaveLength(0);
  });

  it("válido grava na organização atual, com telefone normalizado e consentimento datado, e redireciona", async () => {
    await expect(
      criarPaciente(formulario({ nome: "Lourdes Pereira", telefone: "(11) 98765-4321", consentimento: "on" })),
    ).rejects.toThrow("REDIRECT:/pacientes/p1");
    expect(estado.inseridos).toHaveLength(1);
    const linha = estado.inseridos[0];
    expect(linha.org_id).toBe("org1");
    expect(linha.telefone).toBe("5511987654321");
    expect(typeof linha.consentimento_em).toBe("string");
    expect(linha).not.toHaveProperty("consentimento");
  });

  it("domiciliar sem endereço é recusado", async () => {
    estado.segmento = "domiciliar";
    const r = await criarPaciente(formulario({ nome: "Lourdes Pereira", consentimento: "on" }));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.erros.logradouro).toBe("Endereço é obrigatório para atendimento domiciliar.");
    expect(estado.inseridos).toHaveLength(0);
  });
});

describe("atualizarPaciente", () => {
  it("atualiza só na organização atual, sem exigir o consentimento de novo", async () => {
    estado.resposta = { data: { id: "p1" }, error: null };
    await expect(atualizarPaciente("p1", formulario({ nome: "Lourdes P." }))).rejects.toThrow("REDIRECT:/pacientes/p1");
    expect(estado.atualizados[0].filtros).toEqual([
      ["id", "p1"],
      ["org_id", "org1"],
    ]);
    expect(estado.atualizados[0].valores).not.toHaveProperty("consentimento_em");
  });

  it("devolve erro quando nenhuma linha foi atualizada (paciente de outra organização)", async () => {
    estado.resposta = { data: null, error: null };
    const r = await atualizarPaciente("de-outra-org", formulario({ nome: "Invasor" }));
    expect(r).toEqual({ ok: false, erros: { _form: "Paciente não encontrado." } });
  });
});

describe("obterPaciente", () => {
  it("devolve null quando o paciente não existe ou é de outra organização", async () => {
    estado.resposta = { data: null, error: null };
    expect(await obterPaciente("de-outra-org")).toBeNull();
  });

  it("consulta sempre dentro da organização do usuário, além da RLS", async () => {
    estado.consultas.length = 0;
    estado.resposta = { data: { id: "p1" }, error: null };
    await obterPaciente("p1");
    expect(estado.consultas.some((c) => c[0] === "eq" && c[1] === "org_id")).toBe(true);
  });

  it("devolve null quando o id não é um uuid válido (erro do banco)", async () => {
    estado.resposta = { data: null, error: { code: "22P02" } };
    expect(await obterPaciente("abc")).toBeNull();
  });
});

describe("pacientesParaAgendar", () => {
  const ID = "22222222-2222-4222-8222-222222222222";

  it("lista os ativos por nome sem o corte de 100", async () => {
    estado.resposta = { data: [{ id: "p1", nome: "Lourdes" }], error: null };
    expect(await pacientesParaAgendar()).toEqual([{ id: "p1", nome: "Lourdes" }]);
    expect(estado.consultas).toContainEqual(["eq", "ativo", true]);
    expect(estado.consultas).toContainEqual(["order", "nome"]);
    const limite = estado.consultas.find((c) => c[0] === "limit");
    expect(limite && (limite[1] as number)).toBeGreaterThan(100);
  });

  it("inclui o paciente pedido pela ficha mesmo arquivado", async () => {
    estado.resposta = { data: [], error: null };
    await pacientesParaAgendar(ID);
    expect(estado.consultas).toContainEqual(["or", `ativo.eq.true,id.eq.${ID}`]);
    expect(estado.consultas).not.toContainEqual(["eq", "ativo", true]);
  });

  it("ignora um id que não é uuid em vez de montar o filtro com ele", async () => {
    estado.resposta = { data: [], error: null };
    await pacientesParaAgendar("1,ativo.eq.false");
    expect(estado.consultas.some((c) => c[0] === "or")).toBe(false);
    expect(estado.consultas).toContainEqual(["eq", "ativo", true]);
  });
});

describe("buscarPacientes", () => {
  it("filtra ativos, ordena por nome e limita a 100", async () => {
    estado.resposta = { data: [{ id: "p1", nome: "Lourdes", telefone: null, bairro: null, ativo: true }], error: null };
    const r = await buscarPacientes("");
    expect(r).toHaveLength(1);
    expect(estado.consultas).toContainEqual(["eq", "ativo", true]);
    expect(estado.consultas).toContainEqual(["order", "nome"]);
    expect(estado.consultas).toContainEqual(["limit", 100]);
    expect(estado.consultas.some((c) => c[0] === "ilike")).toBe(false);
  });

  it("escapa % e _ na busca", async () => {
    estado.resposta = { data: [], error: null };
    await buscarPacientes("50%_a");
    expect(estado.consultas).toContainEqual(["ilike", "nome", "%50\\%\\_a%"]);
  });

  it("com incluirArquivados não filtra por ativo", async () => {
    estado.resposta = { data: [], error: null };
    await buscarPacientes("", true);
    expect(estado.consultas).not.toContainEqual(["eq", "ativo", true]);
  });
});

describe("arquivarPaciente", () => {
  it("marca ativo=false na organização atual e volta para a lista", async () => {
    await expect(arquivarPaciente("p1")).rejects.toThrow("REDIRECT:/pacientes");
    expect(estado.atualizados[0].valores).toEqual({ ativo: false });
    expect(estado.atualizados[0].filtros).toEqual([
      ["id", "p1"],
      ["org_id", "org1"],
    ]);
  });
});

describe("reativarPaciente", () => {
  it("marca ativo=true na organização atual e abre a ficha", async () => {
    await expect(reativarPaciente("p1")).rejects.toThrow("REDIRECT:/pacientes/p1");
    expect(estado.atualizados[0].valores).toEqual({ ativo: true });
    expect(estado.atualizados[0].filtros).toEqual([
      ["id", "p1"],
      ["org_id", "org1"],
    ]);
  });
});
