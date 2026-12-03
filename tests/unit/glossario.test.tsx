import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { compilarBase } from "@/conteudo/compilar";
import GlossarioPage from "@/app/(app)/glossario/page";

const pacote = compilarBase("tests/fixtures/conteudo");
vi.mock("@/conteudo/carregar", () => ({ usePacoteConteudo: () => ({ pacote, carregando: false }) }));
vi.mock("@/lib/supabase/navegador", () => ({
  criarClienteNavegador: () => ({
    auth: { getUser: async () => ({ data: { user: { id: "u1" } } }) },
    from: () => ({
      select: () => ({
        then: (ok: (r: unknown) => unknown) => Promise.resolve({ data: [], error: null }).then(ok),
        eq: () => ({ maybeSingle: async () => ({ data: { papel: "estudante" }, error: null }) }),
      }),
    }),
  }),
}));

const termosVisiveis = () =>
  within(screen.getByRole("list", { name: "Termos" }))
    .queryAllByRole("heading", { level: 2 })
    .map((h) => h.textContent);

describe("Glossário", () => {
  it("lista alfabética com índice de letras, definição, contexto e selo", () => {
    render(<GlossarioPage />);
    expect(termosVisiveis()).toEqual(["ADM", "AVC", "SLAP"]);
    const indice = screen.getByRole("navigation", { name: "Índice de letras" });
    expect(within(indice).getByRole("link", { name: "A" })).toHaveAttribute("href", "#letra-A");
    expect(within(indice).getByRole("link", { name: "S" })).toHaveAttribute("href", "#letra-S");
    const adm = document.getElementById("termo-adm")!;
    expect(within(adm).getByText("Amplitude de movimento de uma articulação.")).toBeInTheDocument();
    expect(within(adm).getByText("Avaliação articular")).toBeInTheDocument();
    expect(within(adm).getByText("conteúdo em revisão")).toBeInTheDocument();
  });

  it('buscar "amplitude" encontra ADM pelo sinônimo', async () => {
    render(<GlossarioPage />);
    await userEvent.type(screen.getByRole("searchbox", { name: "Buscar no glossário" }), "amplitude");
    expect(termosVisiveis()).toEqual(["ADM"]);
  });

  it('"adm" e "ÁDM" dão o mesmo resultado', async () => {
    render(<GlossarioPage />);
    const campo = screen.getByRole("searchbox", { name: "Buscar no glossário" });
    await userEvent.type(campo, "adm");
    const a = termosVisiveis();
    await userEvent.clear(campo);
    await userEvent.type(campo, "ÁDM");
    expect(termosVisiveis()).toEqual(a);
    expect(a).toEqual(["ADM"]);
  });

  it("sem resultado mostra mensagem", async () => {
    render(<GlossarioPage />);
    await userEvent.type(screen.getByRole("searchbox", { name: "Buscar no glossário" }), "zzz");
    expect(screen.getByText("Nenhum termo encontrado.")).toBeInTheDocument();
  });
});
