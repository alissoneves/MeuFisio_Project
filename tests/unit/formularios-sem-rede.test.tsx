import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

import { FormAtendimento } from "@/app/(app)/agenda/FormAtendimento";
import { FormEvolucao } from "@/app/(app)/agenda/[id]/evolucao/FormEvolucao";
import { FormLancamento } from "@/app/(app)/financeiro/FormLancamento";
import { FormPaciente } from "@/app/(app)/pacientes/FormPaciente";
import { ProgramaDoDia } from "@/app/p/[token]/ProgramaDoDia";

const SEM_REDE = "Sem conexão. O que você digitou continua na tela: tente de novo.";
const caiu = () => vi.fn().mockRejectedValue(new Error("Failed to fetch"));

describe("sem internet, o formulário destrava e avisa em vez de ficar preso", () => {
  it("FormPaciente", async () => {
    const { container } = render(<FormPaciente segmento="clinica" acao={caiu()} />);
    fireEvent.submit(container.querySelector("form")!);
    expect(await screen.findByRole("alert")).toHaveTextContent(SEM_REDE);
    expect(screen.getByRole("button", { name: "Cadastrar paciente" })).toBeEnabled();
  });

  it("FormAtendimento", async () => {
    const { container } = render(<FormAtendimento segmento="clinica" pacientes={[{ id: "11111111-1111-4111-8111-111111111111", nome: "Lourdes" }]} acao={caiu()} />);
    fireEvent.submit(container.querySelector("form")!);
    expect(await screen.findByRole("alert")).toHaveTextContent(SEM_REDE);
    expect(screen.getByRole("button", { name: "Agendar sessão" })).toBeEnabled();
  });

  it("FormLancamento", async () => {
    const { container } = render(<FormLancamento categorias={[]} hoje="2026-12-15" acao={caiu()} />);
    fireEvent.submit(container.querySelector("form")!);
    expect(await screen.findByRole("alert")).toHaveTextContent(SEM_REDE);
    await waitFor(() => expect(container.querySelector("button[type=submit]")).toBeEnabled());
  });

  it("FormEvolucao: salvar rascunho destrava e mantém o texto", async () => {
    const salvar = caiu();
    render(
      <FormEvolucao
        atendimentoId="at1"
        evolucao={null}
        salvar={salvar}
        assinar={vi.fn()}
        adendo={vi.fn()}
        criarTranscritor={() => ({ suportado: false, iniciar: vi.fn(), parar: vi.fn() })}
      />,
    );
    await userEvent.type(screen.getByLabelText(/Subjetivo/), "Dor 5/10");
    await userEvent.click(screen.getByRole("button", { name: "Salvar rascunho" }));
    expect((await screen.findAllByRole("alert")).some((a) => a.textContent?.includes(SEM_REDE))).toBe(true);
    expect(screen.getByRole("button", { name: "Salvar rascunho" })).toBeEnabled();
    expect(screen.getByLabelText(/Subjetivo/)).toHaveValue("Dor 5/10");
  });

  it("ProgramaDoDia: 'Salvar o dia' destrava e avisa", async () => {
    const itens = [{ id: "i1", nome: "Ponte", instrucoes: null, cuidados: null, youtube_id: null, series: 3, repeticoes: 10, tempo_seg: null, carga: null, observacao: null }];
    render(<ProgramaDoDia token="t" primeiroNome="Lourdes" nomePrograma="Fase 1" itens={itens} inicial={null} enviar={caiu()} />);
    await userEvent.click(screen.getByRole("button", { name: "Fiz: Ponte" }));
    await userEvent.click(screen.getByRole("button", { name: "Salvar o dia" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(SEM_REDE);
    expect(screen.getByRole("button", { name: "Salvar o dia" })).toBeEnabled();
  });
});
