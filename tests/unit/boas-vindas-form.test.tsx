import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const criar = vi.hoisted(() => vi.fn());
vi.mock("@/app/boas-vindas/acoes", () => ({ criarOrganizacao: criar }));

import { FormBoasVindas } from "@/app/boas-vindas/FormBoasVindas";

beforeEach(() => criar.mockReset());

describe("FormBoasVindas", () => {
  it("oferece os três segmentos com descrição", () => {
    render(<FormBoasVindas />);
    expect(screen.getByRole("radio", { name: /Fisioterapia domiciliar/ })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: /Clínica ou consultório/ })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: /Estúdio de Pilates/ })).toBeInTheDocument();
    expect(screen.getByText("Atendo na casa dos pacientes")).toBeInTheDocument();
  });

  it("envia o segmento escolhido e o nome", async () => {
    criar.mockResolvedValue({ ok: true, id: "x" });
    const usuario = userEvent.setup();
    render(<FormBoasVindas />);
    await usuario.click(screen.getByRole("radio", { name: /Estúdio de Pilates/ }));
    await usuario.type(screen.getByLabelText(/Nome do consultório ou estúdio/), "Studio Flex");
    await usuario.click(screen.getByRole("button", { name: "Começar a usar" }));
    await waitFor(() => expect(criar).toHaveBeenCalledTimes(1));
    const dados = criar.mock.calls[0][0] as FormData;
    expect(dados.get("segmento")).toBe("pilates");
    expect(dados.get("nome")).toBe("Studio Flex");
  });

  it("mostra o erro do campo e mantém o que foi digitado", async () => {
    criar.mockResolvedValue({ ok: false, erros: { nome: "Informe o nome do consultório." } });
    const usuario = userEvent.setup();
    render(<FormBoasVindas />);
    await usuario.type(screen.getByLabelText("Cidade"), "Santos");
    await usuario.click(screen.getByRole("button", { name: "Começar a usar" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Informe o nome do consultório.");
    expect(screen.getByLabelText("Cidade")).toHaveValue("Santos");
  });
});
