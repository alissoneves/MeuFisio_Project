import { beforeEach, describe, expect, it, vi } from "vitest";

const estado = vi.hoisted(() => ({
  atendimento: null as Record<string, unknown> | null,
  inseridos: [] as Record<string, unknown>[],
}));

vi.mock("@/lib/organizacao", () => ({ exigirOrganizacao: async () => ({ id: "org1" }) }));
vi.mock("@/lib/supabase/servidor", () => ({
  criarClienteServidor: async () => ({
    from: (tabela: string) => {
      const cadeia: Record<string, unknown> = {
        select: () => cadeia,
        eq: () => cadeia,
        maybeSingle: async () => ({ data: estado.atendimento, error: null }),
        insert: async (linha: Record<string, unknown>) => {
          if (tabela === "links_publicos") estado.inseridos.push(linha);
          return { error: null };
        },
      };
      return cadeia;
    },
  }),
}));
vi.mock("@/lib/supabase/admin", () => ({ criarClienteAdmin: () => ({}) }));

import { hashToken } from "@/lib/links";
import { criarLinkConfirmacao } from "@/lib/links-servidor";

beforeEach(() => {
  estado.inseridos.length = 0;
  estado.atendimento = { id: "at1", org_id: "org1", status: "agendado", inicio: "2026-12-01T12:30:00Z", duracao_min: 50 };
});

describe("criarLinkConfirmacao", () => {
  it("devolve /c/<token> e guarda só o hash, com a expiração 24 h após o fim", async () => {
    const caminho = await criarLinkConfirmacao("at1");
    expect(caminho).toMatch(/^\/c\/[A-Za-z0-9_-]{43}$/);
    const token = caminho.slice(3);
    expect(estado.inseridos).toHaveLength(1);
    expect(estado.inseridos[0]).toMatchObject({
      token_hash: hashToken(token),
      org_id: "org1",
      tipo: "c",
      alvo_id: "at1",
      expira_em: "2026-12-02T13:20:00.000Z",
    });
    expect(JSON.stringify(estado.inseridos[0])).not.toContain(token);
  });

  it.each(["cancelado", "realizado", "faltou"])("recusa atendimento %s", async (status) => {
    estado.atendimento = { ...estado.atendimento, status };
    await expect(criarLinkConfirmacao("at1")).rejects.toThrow("Atendimento não aceita confirmação.");
    expect(estado.inseridos).toHaveLength(0);
  });

  it("recusa atendimento inexistente ou de outra organização", async () => {
    estado.atendimento = null;
    await expect(criarLinkConfirmacao("outro")).rejects.toThrow("Atendimento não encontrado.");
  });
});
