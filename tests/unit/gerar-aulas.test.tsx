import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

const refresh = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));

import { GerarAulas } from "@/app/(app)/turmas/GerarAulas";

const meses = [
  { valor: "2026-12", rotulo: "dezembro de 2026" },
  { valor: "2027-01", rotulo: "janeiro de 2027" },
];

describe("GerarAulas", () => {
  it("gera as aulas do mês escolhido e informa quantas foram criadas", async () => {
    const usuario = userEvent.setup();
    const gerar = vi.fn().mockResolvedValue({ ok: true, criadas: 6 });
    render(<GerarAulas turmaId="t1" meses={meses} gerar={gerar} />);
    await usuario.selectOptions(screen.getByLabelText("Mês"), "janeiro de 2027");
    await usuario.click(screen.getByRole("button", { name: "Gerar aulas" }));
    await waitFor(() => expect(gerar).toHaveBeenCalledWith("t1", "2027-01"));
    expect(await screen.findByRole("status")).toHaveTextContent("6 aulas criadas.");
    expect(refresh).toHaveBeenCalled();
  });

  it("uma aula fica no singular e zero vira aviso de já geradas", async () => {
    const usuario = userEvent.setup();
    const gerar = vi
      .fn()
      .mockResolvedValueOnce({ ok: true, criadas: 1 })
      .mockResolvedValueOnce({ ok: true, criadas: 0 });
    render(<GerarAulas turmaId="t1" meses={meses} gerar={gerar} />);
    await usuario.click(screen.getByRole("button", { name: "Gerar aulas" }));
    expect(await screen.findByRole("status")).toHaveTextContent("1 aula criada.");
    await usuario.click(screen.getByRole("button", { name: "Gerar aulas" }));
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("Aulas já geradas."));
  });

  it("erro vira alerta", async () => {
    const usuario = userEvent.setup();
    render(<GerarAulas turmaId="t1" meses={meses} gerar={vi.fn().mockResolvedValue({ ok: false, erro: "Turma arquivada." })} />);
    await usuario.click(screen.getByRole("button", { name: "Gerar aulas" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Turma arquivada.");
  });
});
