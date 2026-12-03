import { beforeEach, describe, expect, it, vi } from "vitest";

const estado = vi.hoisted(() => ({
  link: null as Record<string, unknown> | null,
  atendimento: null as Record<string, unknown> | null,
  selecoes: [] as string[],
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/organizacao", () => ({ exigirOrganizacao: async () => ({ id: "org1" }) }));
vi.mock("@/lib/supabase/servidor", () => ({ criarClienteServidor: async () => ({}) }));
vi.mock("@/lib/supabase/admin", () => ({
  criarClienteAdmin: () => ({
    from: (tabela: string) => {
      const cadeia: Record<string, unknown> = {
        select: (s: string) => {
          if (tabela === "atendimentos") estado.selecoes.push(s);
          return cadeia;
        },
        eq: () => cadeia,
        maybeSingle: async () => ({
          data: tabela === "links_publicos" ? estado.link : tabela === "atendimentos" ? estado.atendimento : { nome_exibicao: "Dra. Ana" },
          error: null,
        }),
      };
      return cadeia;
    },
  }),
}));

import { buscarPorToken } from "@/lib/links-servidor";

const atendimento = (ativo: boolean) => ({
  id: "at1",
  org_id: "org1",
  status: "agendado",
  inicio: "2026-12-10T12:00:00Z",
  duracao_min: 50,
  profissional_id: "u1",
  pacientes: { nome: "Maria Souza", ativo },
  organizacoes: { nome: "Fisio", segmento: "domiciliar" },
});

beforeEach(() => {
  estado.selecoes.length = 0;
  estado.link = { alvo_id: "at1", org_id: "org1", expira_em: new Date(Date.now() + 86_400_000).toISOString() };
});

describe("buscarPorToken", () => {
  it("paciente ativo: devolve só o primeiro nome e os dados do atendimento", async () => {
    estado.atendimento = atendimento(true);
    expect(await buscarPorToken("t")).toMatchObject({ atendimentoId: "at1", primeiroNome: "Maria", profissional: "Dra. Ana" });
  });

  it("paciente arquivado: o link antigo deixa de funcionar", async () => {
    estado.atendimento = atendimento(false);
    expect(await buscarPorToken("t")).toBeNull();
    expect(estado.selecoes[0]).toContain("pacientes(nome, ativo)");
  });
});
