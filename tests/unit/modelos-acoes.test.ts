import { beforeEach, describe, expect, it, vi } from "vitest";

type Linha = Record<string, unknown>;

const estado = vi.hoisted(() => ({
  linhas: [] as Linha[],
  upserts: [] as { valores: Linha; opcoes: unknown }[],
  apagados: [] as [string, unknown][][],
  erro: null as { message: string } | null,
}));

vi.mock("@/lib/organizacao", () => ({ exigirOrganizacao: async () => ({ id: "org1", nome: "Fisio", segmento: "clinica" }) }));
vi.mock("@/lib/supabase/servidor", () => ({
  criarClienteServidor: async () => ({
    from: () => {
      const filtros: [string, unknown][] = [];
      const cadeia: Record<string, unknown> = {
        select: () => cadeia,
        eq: (c: string, v: unknown) => {
          filtros.push([c, v]);
          return cadeia;
        },
        upsert: (valores: Linha, opcoes: unknown) => {
          estado.upserts.push({ valores, opcoes });
          return cadeia;
        },
        delete: () => {
          estado.apagados.push(filtros);
          return cadeia;
        },
        then: (ok: (v: unknown) => unknown) => ok({ data: estado.linhas, error: estado.erro }),
      };
      return cadeia;
    },
  }),
}));

import { restaurarModelo, salvarModelo } from "@/app/(app)/mais/mensagens/acoes";
import { modelosDaOrganizacao } from "@/lib/modelos-mensagem";
import { MODELOS_PADRAO } from "@/lib/whatsapp";

beforeEach(() => {
  estado.linhas = [];
  estado.upserts.length = 0;
  estado.apagados.length = 0;
  estado.erro = null;
});

describe("salvarModelo", () => {
  it("grava (upsert) na organização atual, com o texto aparado", async () => {
    const r = await salvarModelo("lembrete", "  Oi {primeiro_nome}!  ");
    expect(r.ok).toBe(true);
    expect(estado.upserts).toHaveLength(1);
    expect(estado.upserts[0].valores).toEqual({ org_id: "org1", tipo: "lembrete", texto: "Oi {primeiro_nome}!" });
    expect(estado.upserts[0].opcoes).toEqual({ onConflict: "org_id,tipo" });
  });

  it("texto em branco não grava", async () => {
    expect(await salvarModelo("lembrete", "   ")).toEqual({ ok: false, erros: { texto: "O texto não pode ficar vazio." } });
    expect(estado.upserts).toHaveLength(0);
  });

  it("texto com 1001 caracteres não grava e 1000 grava", async () => {
    expect(await salvarModelo("lembrete", "a".repeat(1001))).toEqual({ ok: false, erros: { texto: "Máximo de 1000 caracteres." } });
    expect((await salvarModelo("lembrete", "a".repeat(1000))).ok).toBe(true);
  });

  it("tipo fora da lista não grava", async () => {
    const r = await salvarModelo("spam" as never, "Oi");
    expect(r.ok).toBe(false);
    expect(estado.upserts).toHaveLength(0);
  });

  it("erro do banco vira mensagem geral", async () => {
    estado.erro = { message: "boom" };
    expect(await salvarModelo("lembrete", "Oi")).toEqual({ ok: false, erros: { _form: "Não foi possível salvar. Tente novamente." } });
  });
});

describe("restaurarModelo", () => {
  it("apaga o modelo da organização atual e do tipo", async () => {
    await restaurarModelo("cobranca");
    expect(estado.apagados[0]).toEqual([
      ["org_id", "org1"],
      ["tipo", "cobranca"],
    ]);
  });

  it("tipo inválido não apaga nada", async () => {
    await restaurarModelo("spam" as never);
    expect(estado.apagados).toHaveLength(0);
  });
});

describe("modelosDaOrganizacao", () => {
  it("devolve o padrão para os tipos sem linha e o texto da organização para os que têm", async () => {
    estado.linhas = [{ tipo: "lembrete", texto: "Meu lembrete {primeiro_nome}" }];
    const m = await modelosDaOrganizacao();
    expect(m.lembrete).toBe("Meu lembrete {primeiro_nome}");
    expect(m.confirmacao).toBe(MODELOS_PADRAO.confirmacao);
  });

  it("ignora linhas de tipos desconhecidos", async () => {
    estado.linhas = [{ tipo: "outro", texto: "x" }];
    expect(await modelosDaOrganizacao()).toEqual(MODELOS_PADRAO);
  });
});
