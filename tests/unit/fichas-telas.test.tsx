import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

const refresh = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));

import { FormModeloFicha } from "@/app/(app)/mais/fichas/FormModeloFicha";
import { GerirFichas } from "@/app/(app)/mais/fichas/GerirFichas";
import { MSG_SEM_REDE } from "@/lib/mensagens";

describe("FormModeloFicha", () => {
  it("monta o modelo: nome, campos com tipo e unidade, adicionar e remover", async () => {
    const salvar = vi.fn().mockResolvedValue({ ok: true, id: "m1" });
    render(<FormModeloFicha salvar={salvar} />);
    await userEvent.type(screen.getByLabelText("Nome da ficha"), "Medidas do joelho");
    await userEvent.type(screen.getByLabelText("Nome do campo 1"), "Flexão");
    await userEvent.selectOptions(screen.getByLabelText("Tipo do campo 1"), "numero");
    await userEvent.type(screen.getByLabelText("Unidade do campo 1"), "graus");
    await userEvent.click(screen.getByRole("button", { name: "Adicionar campo" }));
    await userEvent.type(screen.getByLabelText("Nome do campo 2"), "Dor");
    await userEvent.selectOptions(screen.getByLabelText("Tipo do campo 2"), "nota");
    await userEvent.click(screen.getByRole("button", { name: "Adicionar campo" }));
    expect(screen.getByLabelText("Nome do campo 3")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Remover campo 3" }));
    expect(screen.queryByLabelText("Nome do campo 3")).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Salvar ficha" }));
    expect(salvar).toHaveBeenCalledWith({
      nome: "Medidas do joelho",
      campos: [
        { rotulo: "Flexão", tipo: "numero", unidade: "graus" },
        { rotulo: "Dor", tipo: "nota", unidade: "" },
      ],
    });
  });

  it("mostra o erro do nome e o dos campos em alerta", async () => {
    const salvar = vi.fn().mockResolvedValue({ ok: false, erros: { nome: "Informe o nome da ficha.", campos: "Inclua pelo menos um campo." } });
    render(<FormModeloFicha salvar={salvar} />);
    await userEvent.click(screen.getByRole("button", { name: "Salvar ficha" }));
    const alertas = await screen.findAllByRole("alert");
    expect(alertas.map((a) => a.textContent)).toEqual(expect.arrayContaining(["Informe o nome da ficha.", "Inclua pelo menos um campo."]));
    expect(screen.getByLabelText("Nome da ficha")).toHaveAttribute("aria-invalid", "true");
  });

  it("sem rede, destrava o botão e avisa, mantendo o que foi digitado", async () => {
    const salvar = vi.fn().mockRejectedValue(new Error("Failed to fetch"));
    render(<FormModeloFicha salvar={salvar} />);
    await userEvent.type(screen.getByLabelText("Nome da ficha"), "Minha ficha");
    await userEvent.click(screen.getByRole("button", { name: "Salvar ficha" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(MSG_SEM_REDE);
    expect(screen.getByRole("button", { name: "Salvar ficha" })).toBeEnabled();
    expect(screen.getByLabelText("Nome da ficha")).toHaveValue("Minha ficha");
  });

  it("na edição, devolve o id dos campos que já existiam; campo novo vai sem id", async () => {
    const salvar = vi.fn().mockResolvedValue({ ok: true, id: "m1" });
    render(<FormModeloFicha salvar={salvar} inicial={{ nome: "Postura", campos: [{ id: "c7", rotulo: "Ombros", tipo: "sim_nao" }] }} />);
    await userEvent.click(screen.getByRole("button", { name: "Adicionar campo" }));
    await userEvent.type(screen.getByLabelText("Nome do campo 2"), "Quadril");
    await userEvent.click(screen.getByRole("button", { name: "Salvar ficha" }));
    const enviado = salvar.mock.calls[0][0] as { campos: { id?: string; rotulo: string }[] };
    expect(enviado.campos.map((c) => [c.id, c.rotulo])).toEqual([["c7", "Ombros"], [undefined, "Quadril"]]);
  });

  it("na edição, parte do modelo existente", () => {
    render(<FormModeloFicha salvar={vi.fn()} inicial={{ nome: "Postura", campos: [{ id: "c1", rotulo: "Ombros", tipo: "sim_nao" }] }} />);
    expect(screen.getByLabelText("Nome da ficha")).toHaveValue("Postura");
    expect(screen.getByLabelText("Nome do campo 1")).toHaveValue("Ombros");
    expect(screen.getByLabelText("Tipo do campo 1")).toHaveValue("sim_nao");
  });
});

describe("GerirFichas", () => {
  const modelos = [
    { id: "m1", nome: "Medidas do joelho", ativo: true, campos: [{ id: "c1", rotulo: "Flexão", tipo: "numero" as const }] },
    { id: "m2", nome: "Antiga", ativo: false, campos: [{ id: "c1", rotulo: "X", tipo: "texto" as const }] },
  ];

  it("lista os modelos e deixa arquivar e reativar", async () => {
    const arquivar = vi.fn().mockResolvedValue({ ok: true, id: "x" });
    render(<GerirFichas modelos={modelos} criar={vi.fn()} atualizar={vi.fn()} arquivar={arquivar} />);
    const ativo = screen.getByText("Medidas do joelho").closest("li")!;
    await userEvent.click(within(ativo).getByRole("button", { name: "Arquivar Medidas do joelho" }));
    expect(arquivar).toHaveBeenCalledWith("m1", false);
    const velho = screen.getByText("Antiga").closest("li")!;
    expect(within(velho).getByText("Arquivada")).toBeInTheDocument();
    await userEvent.click(within(velho).getByRole("button", { name: "Reativar Antiga" }));
    expect(arquivar).toHaveBeenCalledWith("m2", true);
  });

  it("sem modelos, orienta a criar o primeiro", () => {
    render(<GerirFichas modelos={[]} criar={vi.fn()} atualizar={vi.fn()} arquivar={vi.fn()} />);
    expect(screen.getByText(/Nenhuma ficha ainda/)).toBeInTheDocument();
  });
});
