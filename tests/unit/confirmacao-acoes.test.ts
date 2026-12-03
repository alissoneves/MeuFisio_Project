import { beforeEach, describe, expect, it, vi } from "vitest";

type Linha = Record<string, unknown> | null;

const estado = vi.hoisted(() => ({
  respostas: {} as Record<string, Linha>,
  consultas: [] as { tabela: string; filtros: [string, unknown][] }[],
  afetadas: 1,
  atualizacoes: [] as { tabela: string; valores: Record<string, unknown>; filtros: [string, unknown][] }[],
}));

vi.mock("@/lib/supabase/admin", () => ({
  criarClienteAdmin: () => ({
    from: (tabela: string) => {
      const filtros: [string, unknown][] = [];
      let valores: Record<string, unknown> | null = null;
      const cadeia: Record<string, unknown> = {
        select: () => cadeia,
        update: (v: Record<string, unknown>) => {
          valores = v;
          estado.atualizacoes.push({ tabela, valores: v, filtros });
          return cadeia;
        },
        eq: (c: string, v: unknown) => {
          filtros.push([c, v]);
          return cadeia;
        },
        maybeSingle: async () => {
          estado.consultas.push({ tabela, filtros });
          return { data: estado.respostas[tabela] ?? null, error: null };
        },
        in: (c: string, v: unknown) => {
          filtros.push([c, v]);
          return cadeia;
        },
        then: (ok: (v: unknown) => unknown) =>
          ok({ data: valores ? Array.from({ length: estado.afetadas }, () => ({ id: "at1" })) : null, error: null }),
      };
      return cadeia;
    },
  }),
}));

import { hashToken } from "@/lib/links";
import { confirmarPresenca, pedirRemarcacao } from "@/app/c/[token]/acoes";

const TOKEN = "token-de-teste";
const daqui = (ms: number) => new Date(Date.now() + ms).toISOString();

function linkValido(status = "agendado") {
  estado.respostas = {
    links_publicos: { alvo_id: "at1", org_id: "org1", expira_em: daqui(3_600_000) },
    atendimentos: {
      id: "at1",
      org_id: "org1",
      status,
      inicio: daqui(86_400_000),
      duracao_min: 50,
      profissional_id: "u1",
      pacientes: { nome: "Lourdes Maria Pereira", ativo: true },
      organizacoes: { nome: "Fisio Teste", segmento: "domiciliar" },
    },
    perfis: { nome_exibicao: "Ana Nogueira" },
  };
}

beforeEach(() => {
  estado.respostas = {};
  estado.afetadas = 1;
  estado.consultas.length = 0;
  estado.atualizacoes.length = 0;
});

describe("confirmarPresenca", () => {
  it("procura o link pelo hash do token e confirma o atendimento achado", async () => {
    linkValido();
    expect(await confirmarPresenca(TOKEN)).toBe("ok");
    const busca = estado.consultas.find((c) => c.tabela === "links_publicos")!;
    expect(busca.filtros).toContainEqual(["token_hash", hashToken(TOKEN)]);
    expect(estado.atualizacoes).toHaveLength(1);
    expect(estado.atualizacoes[0].tabela).toBe("atendimentos");
    expect(estado.atualizacoes[0].valores).toEqual({ status: "confirmado" });
    expect(estado.atualizacoes[0].filtros).toEqual([
      ["id", "at1"],
      ["org_id", "org1"],
      ["status", ["agendado", "confirmado"]],
    ]);
  });

  it("se o status mudou entre a leitura e a gravação (cancelado agora), nada é gravado e o link é inválido", async () => {
    linkValido();
    estado.afetadas = 0;
    expect(await confirmarPresenca(TOKEN)).toBe("invalido");
  });

  it("token inexistente não altera nada", async () => {
    estado.respostas = {};
    expect(await confirmarPresenca(TOKEN)).toBe("invalido");
    expect(estado.atualizacoes).toHaveLength(0);
  });

  it("link expirado é inválido", async () => {
    linkValido();
    estado.respostas.links_publicos = { alvo_id: "at1", org_id: "org1", expira_em: daqui(-1000) };
    expect(await confirmarPresenca(TOKEN)).toBe("invalido");
    expect(estado.atualizacoes).toHaveLength(0);
  });

  it("atendimento cancelado ou realizado é inválido", async () => {
    for (const status of ["cancelado", "realizado", "faltou"]) {
      estado.atualizacoes.length = 0;
      linkValido(status);
      expect(await confirmarPresenca(TOKEN)).toBe("invalido");
      expect(estado.atualizacoes).toHaveLength(0);
    }
  });

  it("confirmar de novo é inofensivo e não grava outra vez", async () => {
    linkValido("confirmado");
    expect(await confirmarPresenca(TOKEN)).toBe("ok");
    expect(estado.atualizacoes).toHaveLength(0);
  });
});

describe("pedirRemarcacao", () => {
  it("grava o pedido e não muda o status", async () => {
    linkValido();
    expect(await pedirRemarcacao(TOKEN)).toBe("ok");
    expect(estado.atualizacoes).toHaveLength(1);
    const { valores } = estado.atualizacoes[0];
    expect(Object.keys(valores)).toEqual(["remarcacao_pedida_em"]);
    expect(typeof valores.remarcacao_pedida_em).toBe("string");
  });

  it("só vale para atendimento ainda agendado ou confirmado e acusa quando nenhuma linha mudou", async () => {
    linkValido();
    estado.afetadas = 0;
    expect(await pedirRemarcacao(TOKEN)).toBe("invalido");
    expect(estado.atualizacoes[0].filtros).toContainEqual(["status", ["agendado", "confirmado"]]);
  });

  it("token inválido não grava", async () => {
    expect(await pedirRemarcacao(TOKEN)).toBe("invalido");
    expect(estado.atualizacoes).toHaveLength(0);
  });
});
