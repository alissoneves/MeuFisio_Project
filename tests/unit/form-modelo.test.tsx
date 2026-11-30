import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

const refresh = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));

import { FormModelo } from "@/app/(app)/mais/mensagens/FormModelo";

function montar(extra: Partial<Parameters<typeof FormModelo>[0]> = {}) {
  const salvar = vi.fn().mockResolvedValue({ ok: true, id: "lembrete" });
  const restaurar = vi.fn().mockResolvedValue(undefined);
  render(
    <FormModelo tipo="lembrete" texto="Oi {primeiro_nome}! " padrao="Padrão {hora}" salvar={salvar} restaurar={restaurar} {...extra} />,
  );
  return { salvar, restaurar };
}

describe("FormModelo", () => {
  it("mostra o rótulo, o texto atual e a prévia com dados de exemplo", () => {
    montar();
    expect(screen.getByLabelText("Lembrete")).toHaveValue("Oi {primeiro_nome}! ");
    expect(screen.getByText("Oi Lourdes!")).toBeInTheDocument();
  });

  it("a prévia acompanha o que é digitado", async () => {
    const usuario = userEvent.setup();
    montar({ texto: "" });
    // "{{" é como o userEvent digita uma chave literal.
    await usuario.type(screen.getByLabelText("Lembrete"), "Às {{hora}");
    expect(screen.getByText("Às 09:30")).toBeInTheDocument();
  });

  it("os botões de variável inserem {variavel} no texto", async () => {
    const usuario = userEvent.setup();
    montar();
    await usuario.click(screen.getByRole("button", { name: "{hora}" }));
    expect(screen.getByLabelText("Lembrete")).toHaveValue("Oi {primeiro_nome}! {hora}");
  });

  it("salvar envia o tipo e o texto e avisa que salvou", async () => {
    const usuario = userEvent.setup();
    const { salvar } = montar();
    await usuario.click(screen.getByRole("button", { name: "Salvar" }));
    await waitFor(() => expect(salvar).toHaveBeenCalledWith("lembrete", "Oi {primeiro_nome}! "));
    expect(await screen.findByRole("status")).toHaveTextContent("Salvo.");
  });

  it("erro ao salvar aparece como alerta", async () => {
    const usuario = userEvent.setup();
    montar({ salvar: vi.fn().mockResolvedValue({ ok: false, erros: { texto: "O texto não pode ficar vazio." } }) });
    await usuario.click(screen.getByRole("button", { name: "Salvar" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("O texto não pode ficar vazio.");
  });

  it("restaurar o padrão chama a ação, volta o texto padrão e atualiza a página", async () => {
    const usuario = userEvent.setup();
    const { restaurar } = montar();
    await usuario.click(screen.getByRole("button", { name: "Restaurar o padrão" }));
    await waitFor(() => expect(restaurar).toHaveBeenCalledWith("lembrete"));
    expect(screen.getByLabelText("Lembrete")).toHaveValue("Padrão {hora}");
    expect(refresh).toHaveBeenCalled();
  });

  it("com o cursor no meio do texto, a variável entra na posição do cursor", async () => {
    const usuario = userEvent.setup();
    montar({ texto: "Oi !" });
    const campo = screen.getByLabelText("Lembrete") as HTMLTextAreaElement;
    await usuario.click(campo);
    campo.setSelectionRange(3, 3);
    await usuario.click(screen.getByRole("button", { name: "{nome}" }));
    expect(campo).toHaveValue("Oi {nome}!");
  });
});
