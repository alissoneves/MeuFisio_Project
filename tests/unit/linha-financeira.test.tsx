import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { LinhaFinanceira } from "@/app/(app)/agenda/[id]/LinhaFinanceira";

describe("LinhaFinanceira", () => {
  it("mostra o valor lançado a receber", () => {
    render(<LinhaFinanceira lancamento={120} pacote={null} />);
    expect(screen.getByText(/Lançado a receber: R\$\s120,00/)).toBeInTheDocument();
  });

  it("mostra o pacote que baixou uma sessão", () => {
    render(<LinhaFinanceira lancamento={null} pacote="Pacote 10" />);
    expect(screen.getByText("Baixou 1 sessão do pacote Pacote 10")).toBeInTheDocument();
  });

  it("sem lançamento nem pacote não mostra nada", () => {
    const { container } = render(<LinhaFinanceira lancamento={null} pacote={null} />);
    expect(container).toBeEmptyDOMElement();
  });
});
