import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { ListaProximoAtendimento } from "@/app/(app)/pacientes/[id]/ListaProximoAtendimento";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

const categorias = [{ id: "c1", nome: "Neuro", termos: "t", total: 1 }];
const biblioteca = [
  { id: "e1", nome: "Equilíbrio", regiao: null, objetivo: null, nivel: null, instrucoes: null, cuidados: null, youtube_id: "abcdefghijk", categoria_id: "c1", canal: null, duracao_seg: null },
  { id: "e2", nome: "Marcha", regiao: null, objetivo: null, nivel: null, instrucoes: null, cuidados: null, youtube_id: null, categoria_id: null, canal: null, duracao_seg: null },
];
const pendente = { id: "p1", exercicioId: "e1", nome: "Equilíbrio", youtube_id: "abcdefghijk", observacao: "com apoio", criado_em: "2026-12-03" };

const base = () => ({
  pacienteId: "pac1",
  pendentes: [] as (typeof pendente)[],
  biblioteca,
  categorias,
  adicionar: vi.fn().mockResolvedValue({ ok: true, id: "x" }),
  remover: vi.fn().mockResolvedValue({ ok: true, id: "p1" }),
});

describe("ListaProximoAtendimento", () => {
  it("lista vazia avisa e oferece adicionar da biblioteca", () => {
    render(<ListaProximoAtendimento {...base()} />);
    expect(screen.getByText("Nenhum exercício para o próximo atendimento.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "+ Adicionar da biblioteca" })).toBeInTheDocument();
  });

  it("mostra nome e observação, e Remover chama remover com o id da pendência", async () => {
    const props = { ...base(), pendentes: [pendente] };
    render(<ListaProximoAtendimento {...props} />);
    expect(screen.getByText("Equilíbrio")).toBeInTheDocument();
    expect(screen.getByText("com apoio")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Remover Equilíbrio" }));
    expect(props.remover).toHaveBeenCalledWith("p1");
  });

  it("escolher um exercício da biblioteca adiciona ao paciente sem observação", async () => {
    const props = base();
    render(<ListaProximoAtendimento {...props} />);
    await userEvent.click(screen.getByRole("button", { name: "+ Adicionar da biblioteca" }));
    const grupo = screen.getByRole("group", { name: "Neuro" });
    await userEvent.click(within(grupo).getByRole("button", { name: "Equilíbrio" }));
    expect(props.adicionar).toHaveBeenCalledWith("pac1", "e1", "");
  });

  it("exercícios sem categoria ficam em 'Sem categoria' e os já na lista não aparecem para adicionar", async () => {
    const props = { ...base(), pendentes: [pendente] };
    render(<ListaProximoAtendimento {...props} />);
    await userEvent.click(screen.getByRole("button", { name: "+ Adicionar da biblioteca" }));
    expect(within(screen.getByRole("group", { name: "Sem categoria" })).getByRole("button", { name: "Marcha" })).toBeInTheDocument();
    expect(screen.queryByRole("group", { name: "Neuro" })).not.toBeInTheDocument();
  });

  it("biblioteca vazia orienta a ir buscar vídeos", async () => {
    render(<ListaProximoAtendimento {...base()} biblioteca={[]} />);
    await userEvent.click(screen.getByRole("button", { name: "+ Adicionar da biblioteca" }));
    expect(screen.getByText(/Sua biblioteca está vazia/)).toBeInTheDocument();
  });

  it("mostra o erro quando não consegue adicionar", async () => {
    const props = { ...base(), adicionar: vi.fn().mockResolvedValue({ ok: false, erros: { _form: "Este exercício já está na lista do paciente." } }) };
    render(<ListaProximoAtendimento {...props} />);
    await userEvent.click(screen.getByRole("button", { name: "+ Adicionar da biblioteca" }));
    await userEvent.click(screen.getByRole("button", { name: "Marcha" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Este exercício já está na lista do paciente.");
  });
});
