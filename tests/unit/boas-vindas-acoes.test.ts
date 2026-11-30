import { beforeEach, describe, expect, it, vi } from "vitest";

const estado = vi.hoisted(() => ({
  chamadas: [] as { nome: string; args: Record<string, unknown> }[],
  erro: null as { message: string } | null,
}));

vi.mock("next/navigation", () => ({
  redirect: (destino: string) => {
    throw new Error(`REDIRECT:${destino}`);
  },
}));
vi.mock("@/lib/supabase/servidor", () => ({
  criarClienteServidor: async () => ({
    rpc: async (nome: string, args: Record<string, unknown>) => {
      estado.chamadas.push({ nome, args });
      return { data: "org1", error: estado.erro };
    },
  }),
}));

import { criarOrganizacao } from "@/app/boas-vindas/acoes";

function formulario(campos: Record<string, string>) {
  const f = new FormData();
  Object.entries(campos).forEach(([k, v]) => f.set(k, v));
  return f;
}

beforeEach(() => {
  estado.chamadas.length = 0;
  estado.erro = null;
});

describe("criarOrganizacao", () => {
  it("segmento inválido devolve a mensagem e não chama o banco", async () => {
    const r = await criarOrganizacao(formulario({ nome: "Fisio", segmento: "academia" }));
    expect(r).toEqual({ ok: false, erros: { segmento: "Escolha como você atende." } });
    expect(estado.chamadas).toHaveLength(0);
  });

  it("nome vazio devolve a mensagem do campo", async () => {
    const r = await criarOrganizacao(formulario({ nome: " ", segmento: "clinica" }));
    expect(r).toEqual({ ok: false, erros: { nome: "Informe o nome do consultório." } });
  });

  it("válido chama a RPC com telefone normalizado e vai para /", async () => {
    await expect(
      criarOrganizacao(formulario({ nome: "Fisio Teste", segmento: "pilates", telefone: "(11) 98765-4321", cidade: "Santos" })),
    ).rejects.toThrow("REDIRECT:/");
    expect(estado.chamadas).toEqual([
      {
        nome: "criar_organizacao",
        args: { p_nome: "Fisio Teste", p_segmento: "pilates", p_crefito: null, p_telefone: "5511987654321", p_cidade: "Santos" },
      },
    ]);
  });

  it("quem já tem consultório (toque duplo) segue para / sem erro", async () => {
    estado.erro = { message: "Você já tem um consultório." };
    await expect(criarOrganizacao(formulario({ nome: "Fisio", segmento: "clinica" }))).rejects.toThrow("REDIRECT:/");
  });

  it("outro erro do banco vira mensagem geral", async () => {
    estado.erro = { message: "boom" };
    const r = await criarOrganizacao(formulario({ nome: "Fisio", segmento: "clinica" }));
    expect(r).toEqual({ ok: false, erros: { _form: "Não foi possível salvar. Tente novamente." } });
  });
});
