import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { CabecalhoAuth } from "@/components/CabecalhoAuth";

describe("CabecalhoAuth", () => {
  it("mostra a marca grande e a frase do produto, centralizadas, nas telas de acesso", () => {
    const { container } = render(<CabecalhoAuth />);
    expect(screen.getByText("MeuFisio")).toBeInTheDocument();
    expect(screen.getByText("Gestão do dia a dia do fisioterapeuta")).toBeInTheDocument();
    const svg = container.querySelector("svg")!;
    expect(Number(svg.getAttribute("width"))).toBeGreaterThanOrEqual(72);
    expect(container.querySelector(".cabecalho-auth")).not.toBeNull();
  });
});
