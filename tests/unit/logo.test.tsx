import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Logo } from "@/components/Logo";

describe("Logo", () => {
  it("mostra o símbolo acessível e o nome", () => {
    render(<Logo />);
    expect(screen.getByRole("img", { name: "MeuFisio" })).toBeInTheDocument();
    expect(screen.getByText("MeuFisio")).toBeInTheDocument();
  });

  it("sem palavra, mostra só o símbolo", () => {
    render(<Logo comPalavra={false} />);
    expect(screen.getByRole("img", { name: "MeuFisio" })).toBeInTheDocument();
    expect(screen.queryByText("MeuFisio")).not.toBeInTheDocument();
  });

  it("duas logos na mesma página não repetem o id do gradiente", () => {
    const { container } = render(
      <>
        <Logo />
        <Logo />
      </>,
    );
    const ids = Array.from(container.querySelectorAll("linearGradient")).map((g) => g.id);
    expect(ids).toHaveLength(2);
    expect(new Set(ids).size).toBe(2);
    for (const id of ids) {
      expect(container.querySelector(`[stroke="url(#${id})"]`)).not.toBeNull();
    }
  });
});
