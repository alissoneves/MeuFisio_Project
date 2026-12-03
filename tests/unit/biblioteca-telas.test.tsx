import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AdicionarAPaciente } from "@/app/(app)/exercicios/AdicionarAPaciente";
import { CartaoBiblioteca } from "@/app/(app)/exercicios/CartaoBiblioteca";
import { Descobrir } from "@/app/(app)/exercicios/Descobrir";
import { GerirCategorias } from "@/app/(app)/exercicios/GerirCategorias";
import type { VideoEncontrado } from "@/lib/youtube-busca";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

const V1: VideoEncontrado = { youtubeId: "abcdefghijk", titulo: "Treino de equilíbrio", canal: "Canal A", duracaoSeg: 372, miniatura: "https://i.ytimg.com/a.jpg" };
const V2: VideoEncontrado = { youtubeId: "lmnopqrstuv", titulo: "Marcha com apoio", canal: "Canal B", duracaoSeg: null, miniatura: "https://i.ytimg.com/b.jpg" };
const categorias = [
  { id: "c1", nome: "Neuro", termos: "t", total: 2 },
  { id: "c2", nome: "Ortopedia", termos: "t", total: 0 },
];

describe("Descobrir", () => {
  const adicionar = vi.fn();
  const definir = vi.fn();
  beforeEach(() => {
    adicionar.mockReset().mockResolvedValue({ ok: true, id: "e1" });
    definir.mockReset().mockResolvedValue({ ok: true, id: "e1" });
  });

  it("ao escolher a categoria já busca, sem precisar tocar em Buscar", async () => {
    const buscar = vi.fn().mockResolvedValue({ ok: true, videos: [V1], naBiblioteca: {} });
    render(<Descobrir categoriaId="c1" nomeCategoria="Neuro" buscar={buscar} adicionar={adicionar} definirCategoria={definir} />);
    expect(await screen.findByText("Treino de equilíbrio")).toBeInTheDocument();
    expect(buscar).toHaveBeenCalledTimes(1);
    expect(buscar).toHaveBeenCalledWith("c1", "");
  });

  it("mostra '+ Biblioteca', 'Na biblioteca' e 'Definir categoria' conforme o vídeo", async () => {
    const buscar = vi.fn().mockResolvedValue({
      ok: true,
      videos: [V1, V2, { ...V1, youtubeId: "zzzzzzzzzzz", titulo: "Sem categoria" }],
      naBiblioteca: { lmnopqrstuv: { id: "e2", categoriaId: "c1" }, zzzzzzzzzzz: { id: "e3", categoriaId: null } },
    });
    render(<Descobrir categoriaId="c1" nomeCategoria="Neuro" buscar={buscar} adicionar={adicionar} definirCategoria={definir} />);
    await userEvent.click(await screen.findByRole("button", { name: "Buscar" }));
    const novo = (await screen.findByText("Treino de equilíbrio")).closest("li")!;
    expect(within(novo).getByRole("button", { name: "+ Biblioteca" })).toBeInTheDocument();
    expect(within(novo).getByText("Canal A · 6:12")).toBeInTheDocument();
    expect(within(screen.getByText("Marcha com apoio").closest("li")!).getByText("Na biblioteca")).toBeInTheDocument();
    expect(within(screen.getByText("Sem categoria").closest("li")!).getByRole("button", { name: "Definir categoria" })).toBeInTheDocument();
    expect(buscar).toHaveBeenCalledWith("c1", "");
  });

  it("'+ Biblioteca' guarda na categoria ativa e passa a mostrar 'Na biblioteca'", async () => {
    const buscar = vi.fn().mockResolvedValue({ ok: true, videos: [V1], naBiblioteca: {} });
    render(<Descobrir categoriaId="c1" nomeCategoria="Neuro" buscar={buscar} adicionar={adicionar} definirCategoria={definir} />);
    await userEvent.type(screen.getByLabelText("Buscar em Neuro"), "equilíbrio AVC");
    await userEvent.click(await screen.findByRole("button", { name: "Buscar" }));
    await userEvent.click(await screen.findByRole("button", { name: "+ Biblioteca" }));
    expect(buscar).toHaveBeenCalledWith("c1", "equilíbrio AVC");
    expect(adicionar).toHaveBeenCalledWith("c1", V1);
    expect(await screen.findByText("Na biblioteca")).toBeInTheDocument();
  });

  it("erro de cota aparece em alerta com o texto do aviso", async () => {
    const buscar = vi.fn().mockResolvedValue({ ok: false, motivo: "cota", mensagem: "Limite diário do YouTube atingido. Volta amanhã.", naBiblioteca: {} });
    render(<Descobrir categoriaId="c1" nomeCategoria="Neuro" buscar={buscar} adicionar={adicionar} definirCategoria={definir} />);
    await userEvent.click(await screen.findByRole("button", { name: "Buscar" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Limite diário do YouTube atingido. Volta amanhã.");
  });

  it("sem resultados avisa em vez de ficar em branco", async () => {
    const buscar = vi.fn().mockResolvedValue({ ok: true, videos: [], naBiblioteca: {} });
    render(<Descobrir categoriaId="c1" nomeCategoria="Neuro" buscar={buscar} adicionar={adicionar} definirCategoria={definir} />);
    await userEvent.click(await screen.findByRole("button", { name: "Buscar" }));
    expect(await screen.findByText("Nenhum vídeo encontrado. Tente outras palavras.")).toBeInTheDocument();
  });
});

describe("AdicionarAPaciente", () => {
  it("busca o paciente pelo nome e adiciona com a observação ao tocar nele", async () => {
    const buscarPacientes = vi.fn().mockResolvedValue([{ id: "p1", nome: "Dona Lourdes" }]);
    const adicionar = vi.fn().mockResolvedValue({ ok: true, id: "x" });
    render(<AdicionarAPaciente exercicioId="e1" buscarPacientes={buscarPacientes} adicionar={adicionar} />);
    await userEvent.type(screen.getByLabelText("Observação (opcional)"), "com apoio");
    await userEvent.type(screen.getByLabelText("Buscar paciente"), "lou");
    await userEvent.click(await screen.findByRole("button", { name: "Dona Lourdes" }));
    expect(buscarPacientes).toHaveBeenLastCalledWith("lou");
    expect(adicionar).toHaveBeenCalledWith("p1", "e1", "com apoio");
    expect(await screen.findByRole("status")).toHaveTextContent("Adicionado a Dona Lourdes.");
  });

  it("resposta atrasada de uma busca antiga não sobrescreve a mais nova", async () => {
    let liberarLento: (v: { id: string; nome: string }[]) => void = () => {};
    const buscarPacientes = vi
      .fn()
      .mockImplementationOnce(() => new Promise((r) => (liberarLento = r)))
      .mockResolvedValueOnce([{ id: "p2", nome: "Lourdes Pereira" }]);
    render(<AdicionarAPaciente exercicioId="e1" buscarPacientes={buscarPacientes} adicionar={vi.fn()} />);
    const campo = screen.getByLabelText("Buscar paciente");
    fireEvent.change(campo, { target: { value: "l" } });
    fireEvent.change(campo, { target: { value: "lou" } });
    expect(await screen.findByRole("button", { name: "Lourdes Pereira" })).toBeInTheDocument();
    liberarLento([{ id: "p1", nome: "Lauro Antigo" }]);
    await new Promise((r) => setTimeout(r, 20));
    expect(screen.queryByRole("button", { name: "Lauro Antigo" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Lourdes Pereira" })).toBeInTheDocument();
  });

  it("mostra o erro devolvido (ex.: já está na lista)", async () => {
    const buscarPacientes = vi.fn().mockResolvedValue([{ id: "p1", nome: "Dona Lourdes" }]);
    const adicionar = vi.fn().mockResolvedValue({ ok: false, erros: { _form: "Este exercício já está na lista do paciente." } });
    render(<AdicionarAPaciente exercicioId="e1" buscarPacientes={buscarPacientes} adicionar={adicionar} />);
    await userEvent.type(screen.getByLabelText("Buscar paciente"), "lou");
    await userEvent.click(await screen.findByRole("button", { name: "Dona Lourdes" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Este exercício já está na lista do paciente.");
  });
});

describe("CartaoBiblioteca", () => {
  const item = { id: "e1", nome: "Treino de equilíbrio", regiao: null, objetivo: null, nivel: null, instrucoes: null, cuidados: null, youtube_id: "abcdefghijk", categoria_id: "c1", canal: "Canal A", duracao_seg: 372 };
  const props = { item, buscarPacientes: vi.fn().mockResolvedValue([]), adicionar: vi.fn(), remover: vi.fn().mockResolvedValue({ ok: true, id: "e1" }) };

  it("'Adicionar a paciente' abre a busca de paciente", async () => {
    render(<CartaoBiblioteca {...props} />);
    expect(screen.queryByLabelText("Buscar paciente")).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Adicionar a paciente" }));
    expect(screen.getByLabelText("Buscar paciente")).toBeInTheDocument();
  });

  it("remover pede confirmação e só então remove", async () => {
    const confirmar = vi.spyOn(window, "confirm");
    confirmar.mockReturnValueOnce(false).mockReturnValueOnce(true);
    render(<CartaoBiblioteca {...props} />);
    await userEvent.click(screen.getByRole("button", { name: "Remover da biblioteca" }));
    expect(props.remover).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: "Remover da biblioteca" }));
    await waitFor(() => expect(props.remover).toHaveBeenCalledWith("e1"));
    confirmar.mockRestore();
  });
});

describe("GerirCategorias", () => {
  it("cria categoria, mostra o erro de nome repetido e só deixa excluir a vazia", async () => {
    const criar = vi.fn().mockResolvedValue({ ok: false, erros: { nome: "Já existe uma categoria com esse nome." } });
    const excluir = vi.fn().mockResolvedValue({ ok: true, id: "c2" });
    render(<GerirCategorias categorias={categorias} criar={criar} renomear={vi.fn()} excluir={excluir} />);
    await userEvent.click(screen.getByText("Gerir categorias"));
    await userEvent.type(screen.getByLabelText("Nova categoria"), "Neuro");
    await userEvent.click(screen.getByRole("button", { name: "Criar categoria" }));
    expect(criar).toHaveBeenCalledWith("Neuro", "exercícios fisioterapia Neuro");
    expect(await screen.findByRole("alert")).toHaveTextContent("Já existe uma categoria com esse nome.");
    expect(screen.getByRole("button", { name: "Excluir Neuro" })).toBeDisabled();
    await userEvent.click(screen.getByRole("button", { name: "Excluir Ortopedia" }));
    expect(excluir).toHaveBeenCalledWith("c2");
  });
});
