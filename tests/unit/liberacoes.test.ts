import { renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { criarVerificadores, useLiberacoes } from "@/lib/liberacoes";

describe("criarVerificadores", () => {
  const base = {
    liberacoes: { "regiao:ombro": false, "area:neurologica": true },
    revisoes: { "teste:speed": "abc" },
  };

  it("estudante: regiao:ombro não liberado → false; liberado → true; sem linha → false", () => {
    const v = criarVerificadores({ ...base, papel: "estudante" });
    expect(v.liberado("regiao:ombro")).toBe(false);
    expect(v.liberado("area:neurologica")).toBe(true);
    expect(v.liberado("regiao:joelho")).toBe(false);
  });

  it("revisor e admin: tudo liberado", () => {
    expect(criarVerificadores({ ...base, papel: "revisor" }).liberado("regiao:ombro")).toBe(true);
    expect(criarVerificadores({ ...base, papel: "admin" }).liberado("regiao:joelho")).toBe(true);
  });

  it("revisado só quando o hash salvo é igual ao atual", () => {
    const v = criarVerificadores({ ...base, papel: "estudante" });
    expect(v.revisado("teste:speed", "abc")).toBe(true);
    expect(v.revisado("teste:speed", "outro")).toBe(false);
    expect(v.revisado("teste:yergason", "abc")).toBe(false);
  });
});

const supabaseFalso = vi.hoisted(() => ({ papel: "estudante" as string }));
vi.mock("@/lib/supabase/navegador", () => ({
  criarClienteNavegador: () => ({
    auth: { getUser: async () => ({ data: { user: { id: "u1" } } }) },
    from: (tabela: string) => {
      const dados: Record<string, unknown[]> = {
        liberacoes: [{ item: "regiao:ombro", liberado: false }, { item: "area:pelvica", liberado: true }],
        revisoes: [{ item: "termo:adm", hash: "h1" }],
      };
      return {
        select: () => ({
          then: (ok: (r: unknown) => unknown) => Promise.resolve({ data: dados[tabela] ?? [], error: null }).then(ok),
          eq: () => ({ maybeSingle: async () => ({ data: { papel: supabaseFalso.papel }, error: null }) }),
        }),
      };
    },
  }),
}));

describe("useLiberacoes", () => {
  beforeEach(() => {
    supabaseFalso.papel = "estudante";
  });

  it("lê liberacoes, revisoes e papel do Supabase", async () => {
    const { result } = renderHook(() => useLiberacoes());
    await waitFor(() => expect(result.current.liberado("area:pelvica")).toBe(true));
    expect(result.current.liberado("regiao:ombro")).toBe(false);
    expect(result.current.revisado("termo:adm", "h1")).toBe(true);
    expect(result.current.revisado("termo:adm", "h2")).toBe(false);
  });

  it("revisor vê tudo liberado", async () => {
    supabaseFalso.papel = "revisor";
    const { result } = renderHook(() => useLiberacoes());
    await waitFor(() => expect(result.current.liberado("regiao:ombro")).toBe(true));
  });
});
