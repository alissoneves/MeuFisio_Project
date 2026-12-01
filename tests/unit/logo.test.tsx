import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Logo } from "@/components/Logo";

describe("Logo", () => {
  it("mostra o símbolo acessível e o nome", () => {
    render(<Logo />);
    expect(screen.getByRole("img", { name: "MeuFisio" })).toBeInTheDocument();
    expect(screen.getByText("MeuFisio")).toBeInTheDocument();
  });

  it("o nome usa a fonte da marca (arredondada, como os traços do símbolo)", () => {
    render(<Logo />);
    expect(screen.getByText("MeuFisio").style.fontFamily).toContain("--fonte-marca");
  });

  it("a palavra pode ser menor que o símbolo (topo das telas de acesso)", () => {
    render(<Logo tamanho={100} escalaPalavra={0.4} />);
    expect(screen.getByText("MeuFisio").style.fontSize).toBe("40px");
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
