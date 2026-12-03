import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { FormAtendimento } from "@/app/(app)/agenda/FormAtendimento";

const pacientes = [
  { id: "11111111-1111-4111-8111-111111111111", nome: "Lourdes Pereira" },
  { id: "22222222-2222-4222-8222-222222222222", nome: "Jorge Alves" },
];
const sucesso = () => vi.fn().mockResolvedValue({ ok: true, id: "x" });

describe("FormAtendimento", () => {
  it.each([
    ["domiciliar", "Agendar visita"],
    ["clinica", "Agendar sessão"],
    ["pilates", "Agendar aula"],
  ] as const)("no segmento %s o botão diz %s", (segmento, rotulo) => {
    render(<FormAtendimento segmento={segmento} pacientes={pacientes} acao={sucesso()} />);
    expect(screen.getByRole("button", { name: rotulo })).toBeInTheDocument();
  });

  it("o endereço da visita só aparece com o local no domicílio", async () => {
    const usuario = userEvent.setup();
    render(<FormAtendimento segmento="clinica" pacientes={pacientes} acao={sucesso()} />);
    expect(screen.queryByLabelText("Endereço da visita")).not.toBeInTheDocument();
    await usuario.selectOptions(screen.getByLabelText("Local"), "domicilio");
    expect(screen.getByLabelText("Endereço da visita")).toBeInTheDocument();
  });

  it("repetir toda semana revela os dias e a data final", async () => {
    const usuario = userEvent.setup();
    render(<FormAtendimento segmento="clinica" pacientes={pacientes} acao={sucesso()} />);
    expect(screen.queryByLabelText("Segunda")).not.toBeInTheDocument();
    await usuario.click(screen.getByLabelText("Repetir toda semana"));
    for (const dia of ["Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado", "Domingo"]) {
      expect(screen.getByLabelText(dia)).toBeInTheDocument();
    }
    expect(screen.getByLabelText("Repetir até")).toBeInTheDocument();
  });

  it("envia os dias marcados e o paciente escolhido", async () => {
    const acao = sucesso();
    const usuario = userEvent.setup();
    render(<FormAtendimento segmento="clinica" pacientes={pacientes} acao={acao} />);
    await usuario.selectOptions(screen.getByLabelText("Paciente"), pacientes[1].id);
    await usuario.click(screen.getByLabelText("Repetir toda semana"));
    await usuario.click(screen.getByLabelText("Terça"));
    await usuario.click(screen.getByLabelText("Quinta"));
    await usuario.click(screen.getByRole("button", { name: "Agendar sessão" }));
    await waitFor(() => expect(acao).toHaveBeenCalledTimes(1));
    const dados = acao.mock.calls[0][0] as FormData;
    expect(dados.get("paciente_id")).toBe(pacientes[1].id);
    expect(dados.getAll("dias")).toEqual(["2", "4"]);
    expect(dados.get("repetir")).toBe("on");
  });

  it("mostra o aviso de conflito e reenvia com ignorar_conflito ao tocar em Agendar mesmo assim", async () => {
    const acao = vi
      .fn()
      .mockResolvedValueOnce({
        ok: false,
        erros: { _conflito: "Já existe atendimento nesse horário." },
        conflitos: [{ id: "x", hora: "09:00", nome: "Jorge Alves" }],
      })
      .mockResolvedValueOnce({ ok: true, id: "x" });
    const usuario = userEvent.setup();
    render(<FormAtendimento segmento="clinica" pacientes={pacientes} acao={acao} />);
    await usuario.click(screen.getByRole("button", { name: "Agendar sessão" }));
    const aviso = await screen.findByRole("alert");
    expect(aviso).toHaveTextContent("Jorge Alves");
    expect(aviso).toHaveTextContent("09:00");
    await usuario.click(screen.getByRole("button", { name: "Agendar mesmo assim" }));
    await waitFor(() => expect(acao).toHaveBeenCalledTimes(2));
    expect((acao.mock.calls[1][0] as FormData).get("ignorar_conflito")).toBe("on");
    expect((acao.mock.calls[0][0] as FormData).get("ignorar_conflito")).toBeNull();
  });

  it("erro de campo aparece com role=alert e aria-invalid, mantendo o que foi digitado", async () => {
    const acao = vi.fn().mockResolvedValue({ ok: false, erros: { hora: "Informe a hora." } });
    const usuario = userEvent.setup();
    render(<FormAtendimento segmento="clinica" pacientes={pacientes} acao={acao} />);
    await usuario.type(screen.getByLabelText("Valor (R$)"), "120");
    await usuario.click(screen.getByRole("button", { name: "Agendar sessão" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Informe a hora.");
    expect(screen.getByLabelText("Hora")).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByLabelText("Valor (R$)")).toHaveValue("120");
  });

  it("começa com o paciente e a data pedidos", () => {
    render(
      <FormAtendimento
        segmento="clinica"
        pacientes={pacientes}
        inicial={{ paciente_id: pacientes[1].id, data: "2026-12-01" }}
        acao={sucesso()}
      />,
    );
    expect(screen.getByLabelText("Paciente")).toHaveValue(pacientes[1].id);
    expect(screen.getByLabelText("Data")).toHaveValue("2026-12-01");
  });
});
