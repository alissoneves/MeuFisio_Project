import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { TelaHoje } from "@/app/(app)/TelaHoje";

const pacientes = { singular: "paciente", plural: "pacientes" };

describe("TelaHoje", () => {
  it("mostra a data, o consultório e o estado vazio com o botão de cadastrar", () => {
    render(<TelaHoje dataTexto="Segunda, 30 nov" nomeOrg="Fisio Teste" pessoa={pacientes} totalPessoas={0} />);
    expect(screen.getByRole("heading", { name: "Segunda, 30 nov" })).toBeInTheDocument();
    expect(screen.getByText("Fisio Teste")).toBeInTheDocument();
    expect(screen.getByText("Nenhum atendimento hoje.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Cadastrar paciente" })).toHaveAttribute("href", "/pacientes/novo");
  });

  it("usa o rótulo do segmento no botão", () => {
    render(
      <TelaHoje dataTexto="x" nomeOrg="Studio" pessoa={{ singular: "aluno", plural: "alunos" }} totalPessoas={0} />,
    );
    expect(screen.getByRole("link", { name: "Cadastrar aluno" })).toBeInTheDocument();
  });

  it("com pessoas cadastradas, mostra o total ativo e leva à lista", () => {
    render(<TelaHoje dataTexto="x" nomeOrg="Fisio" pessoa={pacientes} totalPessoas={3} />);
    expect(screen.getByRole("link", { name: /3 pacientes ativos/ })).toHaveAttribute("href", "/pacientes");
  });

  it("concorda no singular", () => {
    render(<TelaHoje dataTexto="x" nomeOrg="Fisio" pessoa={pacientes} totalPessoas={1} />);
    expect(screen.getByRole("link", { name: /1 paciente ativo/ })).toBeInTheDocument();
  });
});
