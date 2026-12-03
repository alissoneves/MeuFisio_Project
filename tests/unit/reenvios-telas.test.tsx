import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { AbaAvaliacoes } from "@/app/(app)/pacientes/[id]/AbaAvaliacoes";
import { ReenvioSelect } from "@/app/(app)/pacientes/[id]/ReenvioSelect";
import { MSG_SEM_REDE } from "@/lib/mensagens";

describe("ReenvioSelect", () => {
  it("oferece não repetir e 7, 14 ou 30 dias, e mostra o escolhido", () => {
    render(<ReenvioSelect pacienteId="p1" escalaId="end_dor" nomeEscala="END" atual={14} programar={vi.fn()} />);
    const campo = screen.getByLabelText("Repetir END");
    expect(campo).toHaveValue("14");
    expect(screen.getAllByRole("option").map((o) => o.textContent)).toEqual(["Não repetir", "A cada 7 dias", "A cada 14 dias", "A cada 30 dias"]);
  });

  it("escolher um intervalo chama programar e confirma; 'Não repetir' cancela (null)", async () => {
    const programar = vi.fn().mockResolvedValue({ ok: true, id: "p1" });
    render(<ReenvioSelect pacienteId="p1" escalaId="end_dor" nomeEscala="END" atual={null} programar={programar} />);
    await userEvent.selectOptions(screen.getByLabelText("Repetir END"), "7");
    expect(programar).toHaveBeenLastCalledWith("p1", "end_dor", 7);
    expect(await screen.findByRole("status")).toHaveTextContent("Lembrete salvo.");
    await userEvent.selectOptions(screen.getByLabelText("Repetir END"), "");
    expect(programar).toHaveBeenLastCalledWith("p1", "end_dor", null);
  });

  it("erro do servidor e falta de rede aparecem em alerta e voltam o valor anterior", async () => {
    const programar = vi.fn().mockResolvedValueOnce({ ok: false, erros: { _form: "Paciente não encontrado ou arquivado." } }).mockRejectedValueOnce(new Error("rede"));
    render(<ReenvioSelect pacienteId="p1" escalaId="end_dor" nomeEscala="END" atual={null} programar={programar} />);
    await userEvent.selectOptions(screen.getByLabelText("Repetir END"), "30");
    expect(await screen.findByRole("alert")).toHaveTextContent("Paciente não encontrado ou arquivado.");
    expect(screen.getByLabelText("Repetir END")).toHaveValue("");
    await userEvent.selectOptions(screen.getByLabelText("Repetir END"), "30");
    expect(await screen.findByRole("alert")).toHaveTextContent(MSG_SEM_REDE);
  });
});

describe("AbaAvaliacoes com lembretes", () => {
  const base = {
    pacienteId: "p1",
    telefone: null,
    primeiroNome: "Ana",
    modelo: "",
    historico: [],
    escalas: [{ id: "end_dor", nome: "END", paciente: true }, { id: "berg", nome: "Berg", paciente: false }],
    criar: vi.fn(),
    registrar: vi.fn(),
  };

  it("mostra o seletor só para escalas que o paciente responde, já com o intervalo atual", () => {
    render(<AbaAvaliacoes {...base} reenvios={[{ escala_id: "end_dor", intervalo_dias: 30, proximo_em: "2026-12-30" }]} programar={vi.fn()} />);
    expect(screen.getByLabelText("Repetir END")).toHaveValue("30");
    expect(screen.queryByLabelText("Repetir Berg")).not.toBeInTheDocument();
  });
});
