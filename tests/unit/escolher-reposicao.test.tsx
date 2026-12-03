import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { EscolherReposicao } from "@/app/(app)/agenda/[id]/reposicao/EscolherReposicao";

const aulas = [
  { turma_id: "tB", turma_nome: "Quarta 19h", inicio: "2026-12-09T22:00:00.000Z", vagas: 2 },
  { turma_id: "tC", turma_nome: "Sexta 08h", inicio: "2026-12-11T11:00:00.000Z", vagas: 1 },
];

describe("EscolherReposicao", () => {
  it("lista cada aula com dia, hora, turma e vagas", () => {
    render(<EscolherReposicao origemId="a0" aulas={aulas} marcar={vi.fn()} />);
    expect(screen.getByText(/Quarta 19h/)).toBeInTheDocument();
    expect(screen.getByText(/19:00/)).toBeInTheDocument();
    expect(screen.getByText(/2 vagas/)).toBeInTheDocument();
    expect(screen.getByText(/1 vaga\b/)).toBeInTheDocument();
  });

  it("Marcar chama a ação com a aula escolhida", async () => {
    const usuario = userEvent.setup();
    const marcar = vi.fn().mockResolvedValue({ ok: true, id: "n1" });
    render(<EscolherReposicao origemId="a0" aulas={aulas} marcar={marcar} />);
    await usuario.click(screen.getAllByRole("button", { name: /Marcar/ })[1]);
    await waitFor(() => expect(marcar).toHaveBeenCalledWith("a0", "tC", "2026-12-11T11:00:00.000Z"));
  });

  it("erro da ação aparece como alerta", async () => {
    const usuario = userEvent.setup();
    const marcar = vi.fn().mockResolvedValue({ ok: false, erros: { _form: "Essa aula ficou sem vaga." } });
    render(<EscolherReposicao origemId="a0" aulas={aulas} marcar={marcar} />);
    await usuario.click(screen.getAllByRole("button", { name: /Marcar/ })[0]);
    expect(await screen.findByRole("alert")).toHaveTextContent("Essa aula ficou sem vaga.");
  });

  it("sem aula com vaga explica", () => {
    render(<EscolherReposicao origemId="a0" aulas={[]} marcar={vi.fn()} />);
    expect(screen.getByText("Nenhuma aula com vaga nos próximos 30 dias.")).toBeInTheDocument();
  });
});
