import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { TemaToggle } from "@/components/TemaToggle";

describe("TemaToggle", () => {
  it("sem valor salvo, data-tema fica indefinido", () => {
    render(<TemaToggle />);
    expect(document.documentElement.dataset.tema).toBeUndefined();
  });

  it("clique alterna claro e escuro e salva em localStorage", async () => {
    const user = userEvent.setup();
    render(<TemaToggle />);
    const botao = screen.getByRole("button");
    await user.click(botao);
    const primeiro = document.documentElement.dataset.tema;
    expect(["claro", "escuro"]).toContain(primeiro);
    expect(localStorage.getItem("meufisio-tema")).toBe(primeiro);
    await user.click(botao);
    const segundo = document.documentElement.dataset.tema;
    expect(segundo).not.toBe(primeiro);
    expect(localStorage.getItem("meufisio-tema")).toBe(segundo);
  });

  it("alterna de claro para escuro quando ja salvo como claro", async () => {
    localStorage.setItem("meufisio-tema", "claro");
    document.documentElement.dataset.tema = "claro";
    const user = userEvent.setup();
    render(<TemaToggle />);
    await user.click(screen.getByRole("button"));
    expect(document.documentElement.dataset.tema).toBe("escuro");
  });
});
