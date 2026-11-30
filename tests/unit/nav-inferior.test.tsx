import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { NavInferior } from "@/components/NavInferior";

describe("NavInferior", () => {
  it("tem os cinco destinos na ordem, com o botão central de adicionar", () => {
    render(<NavInferior />);
    expect(screen.getAllByRole("link").map((a) => a.getAttribute("href"))).toEqual([
      "/",
      "/agenda",
      "/novo",
      "/pacientes",
      "/mais",
    ]);
    expect(screen.getByRole("link", { name: "Adicionar" })).toHaveAttribute("href", "/novo");
  });

  it("marca a aba ativa e usa o rótulo do segmento para as pessoas", () => {
    render(<NavInferior ativa="pacientes" rotuloPessoas="Alunos" />);
    const aba = screen.getByRole("link", { name: /Alunos/ });
    expect(aba).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: /Hoje/ })).not.toHaveAttribute("aria-current");
  });

  it("o rótulo padrão é Pacientes", () => {
    render(<NavInferior ativa="hoje" />);
    expect(screen.getByRole("link", { name: /Pacientes/ })).toBeInTheDocument();
  });

  it("traz a marca e o texto do botão de adicionar para a barra lateral, sem criar novos links", () => {
    render(<NavInferior ativa="hoje" />);
    expect(screen.getByText("MeuFisio")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Adicionar" })).toHaveTextContent("Adicionar");
    expect(screen.getAllByRole("link")).toHaveLength(5);
  });
});
