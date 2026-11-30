import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

const refresh = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));

import { AlunosDaTurma } from "@/app/(app)/turmas/AlunosDaTurma";

const alunos = [
  { id: "p1", nome: "Lourdes Pereira" },
  { id: "p2", nome: "Marta Souza" },
];
const disponiveis = [{ id: "p3", nome: "Carla Dias" }];

function montar(extra: Partial<Parameters<typeof AlunosDaTurma>[0]> = {}) {
  const adicionar = vi.fn().mockResolvedValue({ ok: true, id: "t1" });
  const remover = vi.fn().mockResolvedValue(undefined);
  render(
    <AlunosDaTurma
      turmaId="t1"
      capacidade={3}
      alunos={alunos}
      disponiveis={disponiveis}
      adicionar={adicionar}
      remover={remover}
      {...extra}
    />,
  );
  return { adicionar, remover };
}

describe("AlunosDaTurma", () => {
  it("lista os alunos e as vagas", () => {
    montar();
    expect(screen.getByText("Lourdes Pereira")).toBeInTheDocument();
    expect(screen.getByText("2 de 3 vagas ocupadas")).toBeInTheDocument();
  });

  it("remover chama a ação com a turma e o aluno e atualiza a página", async () => {
    const usuario = userEvent.setup();
    const { remover } = montar();
    await usuario.click(screen.getByRole("button", { name: "Remover Lourdes Pereira" }));
    await waitFor(() => expect(remover).toHaveBeenCalledWith("t1", "p1"));
    expect(refresh).toHaveBeenCalled();
  });

  it("adicionar só fica habilitado com um aluno escolhido", async () => {
    const usuario = userEvent.setup();
    const { adicionar } = montar();
    const botao = screen.getByRole("button", { name: "Adicionar aluno" });
    expect(botao).toBeDisabled();
    await usuario.selectOptions(screen.getByLabelText("Aluno"), "Carla Dias");
    expect(botao).toBeEnabled();
    await usuario.click(botao);
    await waitFor(() => expect(adicionar).toHaveBeenCalledWith("t1", "p3"));
  });

  it("erro ao adicionar aparece como alerta", async () => {
    const usuario = userEvent.setup();
    montar({ adicionar: vi.fn().mockResolvedValue({ ok: false, erros: { _form: "A turma está cheia." } }) });
    await usuario.selectOptions(screen.getByLabelText("Aluno"), "Carla Dias");
    await usuario.click(screen.getByRole("button", { name: "Adicionar aluno" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("A turma está cheia.");
  });

  it("turma cheia avisa e não oferece adicionar", () => {
    montar({ capacidade: 2 });
    expect(screen.getByText("Turma cheia: remova um aluno para incluir outro.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Adicionar aluno" })).not.toBeInTheDocument();
  });

  it("sem alunos orienta o próximo passo", () => {
    montar({ alunos: [] });
    expect(screen.getByText("Nenhum aluno na turma ainda.")).toBeInTheDocument();
  });
});
