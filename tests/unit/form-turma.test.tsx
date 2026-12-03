import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
const refresh = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));

import { FormTurma } from "@/app/(app)/turmas/FormTurma";

describe("FormTurma", () => {
  it("tem os campos da turma com a duração padrão de 50 minutos", () => {
    render(<FormTurma acao={vi.fn()} />);
    expect(screen.getByLabelText("Nome da turma")).toBeInTheDocument();
    expect(screen.getByLabelText("Dia da semana")).toBeInTheDocument();
    expect(screen.getByLabelText("Hora")).toBeInTheDocument();
    expect(screen.getByLabelText("Duração (min)")).toHaveValue(50);
    expect(screen.getByLabelText("Capacidade")).toBeInTheDocument();
  });

  it("envia os valores digitados para a ação", async () => {
    const usuario = userEvent.setup();
    const acao = vi.fn().mockResolvedValue({ ok: true, id: "t1" });
    render(<FormTurma acao={acao} />);
    await usuario.type(screen.getByLabelText("Nome da turma"), "Terça 18h");
    await usuario.selectOptions(screen.getByLabelText("Dia da semana"), "Terça");
    await usuario.type(screen.getByLabelText("Hora"), "18:00");
    await usuario.type(screen.getByLabelText("Capacidade"), "6");
    await usuario.click(screen.getByRole("button", { name: "Criar turma" }));
    await waitFor(() => expect(acao).toHaveBeenCalledTimes(1));
    const f = acao.mock.calls[0][0] as FormData;
    expect(f.get("nome")).toBe("Terça 18h");
    expect(f.get("dia_semana")).toBe("2");
    expect(f.get("hora")).toBe("18:00");
    expect(f.get("capacidade")).toBe("6");
  });

  it("mostra o erro de cada campo ligado ao campo", async () => {
    const usuario = userEvent.setup();
    const acao = vi.fn().mockResolvedValue({
      ok: false,
      erros: { capacidade: "Capacidade de 1 a 30 alunos.", _form: "Turmas existem só no Pilates." },
    });
    render(<FormTurma acao={acao} />);
    await usuario.click(screen.getByRole("button", { name: "Criar turma" }));
    expect(await screen.findByText("Capacidade de 1 a 30 alunos.")).toBeInTheDocument();
    expect(screen.getByLabelText("Capacidade")).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByText("Turmas existem só no Pilates.")).toBeInTheDocument();
  });

  it("na edição vem preenchido e o botão salva", () => {
    render(
      <FormTurma
        acao={vi.fn()}
        inicial={{ nome: "Quarta 19h", dia_semana: 3, hora: "19:00", duracao_min: 60, capacidade: 5 }}
      />,
    );
    expect(screen.getByLabelText("Nome da turma")).toHaveValue("Quarta 19h");
    expect(screen.getByLabelText("Dia da semana")).toHaveValue("3");
    expect(screen.getByRole("button", { name: "Salvar turma" })).toBeInTheDocument();
  });

  it("salvar a edição avisa, atualiza a página e lembra de gerar as aulas de novo", async () => {
    const usuario = userEvent.setup();
    const acao = vi.fn().mockResolvedValue({ ok: true, id: "t1" });
    render(
      <FormTurma acao={acao} inicial={{ nome: "Quarta 19h", dia_semana: 3, hora: "19:00", duracao_min: 60, capacidade: 5 }} />,
    );
    await usuario.click(screen.getByRole("button", { name: "Salvar turma" }));
    expect(await screen.findByRole("status")).toHaveTextContent("Turma salva. Se mudou o dia ou a hora, gere as aulas de novo.");
    expect(refresh).toHaveBeenCalled();
  });
});
