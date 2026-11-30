import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { FormPaciente } from "@/app/(app)/pacientes/FormPaciente";

const sucesso = () => vi.fn().mockResolvedValue({ ok: true, id: "p1" });

describe("FormPaciente", () => {
  it("no domiciliar o endereço vem antes do contato", () => {
    render(<FormPaciente segmento="domiciliar" acao={sucesso()} />);
    const logradouro = screen.getByLabelText("Logradouro");
    const telefone = screen.getByLabelText("Telefone");
    expect(logradouro.compareDocumentPosition(telefone) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("na clínica o contato vem antes do endereço", () => {
    render(<FormPaciente segmento="clinica" acao={sucesso()} />);
    const logradouro = screen.getByLabelText("Logradouro");
    const telefone = screen.getByLabelText("Telefone");
    expect(telefone.compareDocumentPosition(logradouro) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it.each([
    ["clinica", "Cadastrar paciente"],
    ["domiciliar", "Cadastrar paciente"],
    ["pilates", "Cadastrar aluno"],
  ] as const)("no segmento %s o botão diz %s", (segmento, rotulo) => {
    render(<FormPaciente segmento={segmento} acao={sucesso()} />);
    expect(screen.getByRole("button", { name: rotulo })).toBeInTheDocument();
  });

  it("na edição, o botão salva e o consentimento não é pedido de novo", () => {
    render(<FormPaciente segmento="clinica" inicial={{ nome: "Lourdes Pereira" }} acao={sucesso()} />);
    expect(screen.getByRole("button", { name: "Salvar alterações" })).toBeInTheDocument();
    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Nome")).toHaveValue("Lourdes Pereira");
  });

  it("mostra o erro do campo com aria-invalid e mantém o que foi digitado", async () => {
    const acao = vi.fn().mockResolvedValue({
      ok: false,
      erros: { logradouro: "Endereço é obrigatório para atendimento domiciliar." },
    });
    const usuario = userEvent.setup();
    render(<FormPaciente segmento="domiciliar" acao={acao} />);
    await usuario.type(screen.getByLabelText("Nome"), "Lourdes Pereira");
    await usuario.click(screen.getByRole("button", { name: "Cadastrar paciente" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Endereço é obrigatório para atendimento domiciliar.");
    expect(screen.getByLabelText("Logradouro")).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByLabelText("Nome")).toHaveValue("Lourdes Pereira");
  });

  it("envia consentimento=on quando o checkbox está marcado", async () => {
    const acao = sucesso();
    const usuario = userEvent.setup();
    render(<FormPaciente segmento="clinica" acao={acao} />);
    await usuario.type(screen.getByLabelText("Nome"), "Lourdes Pereira");
    await usuario.click(screen.getByRole("checkbox"));
    await usuario.click(screen.getByRole("button", { name: "Cadastrar paciente" }));
    await waitFor(() => expect(acao).toHaveBeenCalledTimes(1));
    const dados = acao.mock.calls[0][0] as FormData;
    expect(dados.get("consentimento")).toBe("on");
    expect(dados.get("nome")).toBe("Lourdes Pereira");
  });
});
