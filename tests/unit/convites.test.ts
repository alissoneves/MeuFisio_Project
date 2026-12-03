import { beforeEach, describe, expect, it, vi } from "vitest";

const papel = vi.hoisted(() => ({ atual: "estudante" as string | null }));
const insercoes = vi.hoisted(() => [] as unknown[]);

vi.mock("@/lib/supabase/servidor", () => ({
  criarClienteServidor: async () => ({
    auth: { getUser: async () => ({ data: { user: papel.atual ? { id: "u1" } : null } }) },
    from: () => ({
      select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { papel: papel.atual } }) }) }),
    }),
  }),
}));
vi.mock("@/lib/supabase/admin", () => ({
  criarClienteAdmin: () => ({
    from: () => ({
      insert: async (linha: unknown) => {
        insercoes.push(linha);
        return { error: null };
      },
    }),
  }),
}));

import { dadosNovoConvite, gerarCodigoConvite } from "@/lib/acesso";
import { criarConvite, definirCadastroPublico, definirPapel, listarConvites } from "@/app/(app)/admin/convites/acoes";

describe("gerarCodigoConvite", () => {
  it("gera 8 caracteres só do alfabeto sem ambiguidade", () => {
    for (let i = 0; i < 1000; i++) {
      expect(gerarCodigoConvite()).toMatch(/^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{8}$/);
    }
  });
});

describe("dadosNovoConvite (script convite:criar)", () => {
  it("gera código que sobrevive à normalização do formulário (trim + maiúsculas)", () => {
    for (let i = 0; i < 200; i++) {
      const { codigo } = dadosNovoConvite(null, new Date("2026-11-18T12:00:00Z"));
      expect(codigo.trim().toUpperCase()).toBe(codigo);
      expect(codigo).toMatch(/^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{8}$/);
    }
  });

  it("expira em 14 dias e guarda o e-mail", () => {
    const r = dadosNovoConvite("a@b.com", new Date("2026-11-18T12:00:00Z"));
    expect(r.email).toBe("a@b.com");
    expect(r.expira_em).toBe("2026-12-02T12:00:00.000Z");
  });
});

describe("ações de admin", () => {
  beforeEach(() => {
    papel.atual = "estudante";
    insercoes.length = 0;
  });

  it("recusam quem não é admin", async () => {
    await expect(criarConvite({ diasValidade: 14 })).rejects.toThrow("Sem permissão");
    await expect(listarConvites()).rejects.toThrow("Sem permissão");
    await expect(definirCadastroPublico(true)).rejects.toThrow("Sem permissão");
    await expect(definirPapel("x", "admin")).rejects.toThrow("Sem permissão");
    expect(insercoes).toHaveLength(0);
  });

  it("recusam anônimo", async () => {
    papel.atual = null;
    await expect(criarConvite({ diasValidade: 14 })).rejects.toThrow("Sem permissão");
  });

  it("admin cria convite com link de cadastro", async () => {
    papel.atual = "admin";
    const r = await criarConvite({ email: "a@b.com", diasValidade: 7 });
    expect(r.codigo).toHaveLength(8);
    expect(r.link).toBe(`http://localhost:3000/cadastrar?convite=${r.codigo}`);
    expect(insercoes).toHaveLength(1);
  });
});
