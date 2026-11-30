import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const replace = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace }) }));

import { BuscaPacientes } from "@/app/(app)/pacientes/BuscaPacientes";

beforeEach(() => {
  vi.useFakeTimers();
  replace.mockReset();
});
afterEach(() => vi.useRealTimers());

describe("BuscaPacientes", () => {
  it("não navega na primeira renderização", () => {
    render(<BuscaPacientes valorInicial="" rotulo="paciente" />);
    act(() => vi.advanceTimersByTime(1000));
    expect(replace).not.toHaveBeenCalled();
  });

  it("espera 250 ms de pausa antes de buscar e codifica o termo", () => {
    render(<BuscaPacientes valorInicial="" rotulo="paciente" />);
    fireEvent.change(screen.getByRole("searchbox", { name: "Buscar paciente" }), { target: { value: "lour des" } });
    act(() => vi.advanceTimersByTime(249));
    expect(replace).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(1));
    expect(replace).toHaveBeenCalledWith("/pacientes?q=lour%20des");
  });

  it("campo vazio volta para a lista sem filtro", () => {
    render(<BuscaPacientes valorInicial="lour" rotulo="aluno" />);
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "" } });
    act(() => vi.advanceTimersByTime(250));
    expect(replace).toHaveBeenCalledWith("/pacientes");
  });
});
