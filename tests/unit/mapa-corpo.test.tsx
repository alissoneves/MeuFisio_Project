import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { MapaCorpo, REGIOES_MAPA } from "@/components/MapaCorpo";

describe("MapaCorpo", () => {
  it("tem as 10 regiões da v1", () => {
    expect(new Set(REGIOES_MAPA)).toEqual(
      new Set(["cabeca_atm", "cervical", "toracica", "lombar", "ombro", "cotovelo", "punho_mao", "quadril", "joelho", "tornozelo_pe"]),
    );
  });

  it("tocar no ombro direito (frente) seleciona ombro/direito e mostra 'Ombro D'", async () => {
    const aoSelecionar = vi.fn();
    render(<MapaCorpo vista="frente" regioesLiberadas={() => true} aoSelecionar={aoSelecionar} />);
    await userEvent.click(screen.getByRole("button", { name: "Ombro direito" }));
    expect(aoSelecionar).toHaveBeenCalledWith({ regiaoId: "ombro", lado: "direito" });
    expect(screen.getByText("Ombro D")).toBeInTheDocument();
  });

  it("costas + lombar seleciona lombar/central", async () => {
    const aoSelecionar = vi.fn();
    render(<MapaCorpo vista="frente" regioesLiberadas={() => true} aoSelecionar={aoSelecionar} />);
    expect(screen.queryByRole("button", { name: "Coluna lombar" })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Costas" }));
    await userEvent.click(screen.getByRole("button", { name: "Coluna lombar" }));
    expect(aoSelecionar).toHaveBeenCalledWith({ regiaoId: "lombar", lado: "central" });
    expect(screen.getByText("Coluna lombar")).toBeInTheDocument();
  });

  it("região não liberada mostra 'em breve' e não seleciona", async () => {
    const aoSelecionar = vi.fn();
    render(
      <MapaCorpo vista="frente" regioesLiberadas={(id) => id !== "joelho"} aoSelecionar={aoSelecionar} />,
    );
    await userEvent.click(screen.getByRole("button", { name: "Joelho esquerdo" }));
    expect(aoSelecionar).not.toHaveBeenCalled();
    expect(screen.getByText("em breve")).toBeInTheDocument();
  });

  it("mostra o selecionado inicial", () => {
    render(
      <MapaCorpo
        vista="frente"
        selecionado={{ regiaoId: "joelho", lado: "esquerdo" }}
        regioesLiberadas={() => true}
        aoSelecionar={() => {}}
      />,
    );
    expect(screen.getByText("Joelho E")).toBeInTheDocument();
  });
});
