import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SeloRevisao } from "@/components/SeloRevisao";

const estado = vi.hoisted(() => ({ papel: "revisor", revisoes: [] as { item: string; hash: string }[] }));
vi.mock("@/lib/supabase/navegador", () => ({
  criarClienteNavegador: () => ({
    auth: { getUser: async () => ({ data: { user: { id: "u1" } } }) },
    from: (tabela: string) => ({
      select: () => ({
        then: (ok: (r: unknown) => unknown) =>
          Promise.resolve({ data: tabela === "revisoes" ? estado.revisoes : [], error: null }).then(ok),
        eq: () => ({ maybeSingle: async () => ({ data: { papel: estado.papel }, error: null }) }),
      }),
    }),
  }),
}));
const acoes = vi.hoisted(() => ({
  marcarRevisado: vi.fn(async () => ({ ok: true })),
  desmarcarRevisado: vi.fn(async () => ({ ok: true })),
  enviarSugestao: vi.fn(async () => ({ ok: true })),
}));
vi.mock("@/app/(app)/admin/revisao/acoes", () => acoes);

beforeEach(() => {
  estado.papel = "revisor";
  estado.revisoes = [];
  Object.values(acoes).forEach((f) => f.mockClear());
});

describe("Selo/Botão de revisão", () => {
  it("estudante vê só o selo", async () => {
    estado.papel = "estudante";
    render(<SeloRevisao item="teste:speed" hash="h1" />);
    expect(screen.getByText("conteúdo em revisão")).toBeInTheDocument();
    await new Promise((r) => setTimeout(r, 20));
    expect(screen.queryByRole("button", { name: "Marcar como revisado" })).not.toBeInTheDocument();
  });

  it("revisor marca como revisado e o selo some", async () => {
    render(<SeloRevisao item="teste:speed" hash="h1" />);
    await userEvent.click(await screen.findByRole("button", { name: "Marcar como revisado" }));
    expect(acoes.marcarRevisado).toHaveBeenCalledWith("teste:speed", "h1");
    expect(await screen.findByRole("button", { name: "Desfazer revisão" })).toBeInTheDocument();
    expect(screen.queryByText("conteúdo em revisão")).not.toBeInTheDocument();
  });

  it("revisor envia sugestão de correção", async () => {
    render(<SeloRevisao item="teste:speed" hash="h1" />);
    await userEvent.click(await screen.findByRole("button", { name: "Sugerir correção" }));
    await userEvent.type(screen.getByLabelText("Sugestão para teste:speed"), "Rever interpretação");
    await userEvent.click(screen.getByRole("button", { name: "Enviar sugestão" }));
    await waitFor(() => expect(acoes.enviarSugestao).toHaveBeenCalledWith("teste:speed", "Rever interpretação"));
    expect(await screen.findByText("Sugestão enviada.")).toBeInTheDocument();
  });
});
