import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { AbaProntuario } from "@/app/(app)/pacientes/[id]/AbaProntuario";
import type { EvolucaoResumo } from "@/app/(app)/prontuario/acoes";

const base: EvolucaoResumo = {
  id: "e1",
  atendimento_id: "at1",
  dor: 6,
  condutas: ["TENS", "Cinesioterapia"],
  origem: "manual",
  assinada_em: "2026-12-01T13:00:00Z",
  criado_em: "2026-12-01T12:00:00Z",
  subjetivo: "Refere dor lombar 6/10 desde segunda.",
  atendimentos: { inicio: "2026-12-01T12:00:00Z" },
};

describe("AbaProntuario", () => {
  it("sem evoluções orienta onde registrar", () => {
    render(<AbaProntuario evolucoes={[]} />);
    expect(screen.getByText("Nenhuma evolução registrada ainda. Registre pelo atendimento.")).toBeInTheDocument();
  });

  it("lista cada evolução com o selo, a dor, as condutas e o link para abri-la", () => {
    render(
      <AbaProntuario
        evolucoes={[base, { ...base, id: "e2", atendimento_id: "at2", assinada_em: null, dor: null, condutas: [], subjetivo: "" }]}
      />,
    );
    const links = screen.getAllByRole("link");
    expect(links[0]).toHaveAttribute("href", "/agenda/at1/evolucao");
    expect(links[1]).toHaveAttribute("href", "/agenda/at2/evolucao");
    expect(screen.getByText("Assinada")).toBeInTheDocument();
    expect(screen.getByText("Rascunho")).toBeInTheDocument();
    expect(screen.getByText(/Dor 6\/10/)).toBeInTheDocument();
    expect(screen.getByText(/TENS, Cinesioterapia/)).toBeInTheDocument();
    expect(screen.getByText(/Refere dor lombar/)).toBeInTheDocument();
  });

  it("marca a evolução organizada pela IA", () => {
    render(<AbaProntuario evolucoes={[{ ...base, origem: "ia" }]} />);
    expect(screen.getByText("Organizada com IA")).toBeInTheDocument();
  });
});
