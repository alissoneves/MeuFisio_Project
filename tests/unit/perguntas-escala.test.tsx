import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { PerguntasEscala } from "@/components/PerguntasEscala";
import type { Escala } from "@/conteudo/schema";

const dor: Escala = {
  id: "end_dor",
  nome: "Escala de dor",
  referencia: "r",
  licenca: "livre",
  itens: [{ id: "intensidade", texto: "Quanto dói agora?", opcoes: [0, 1, 2, 3].map((v) => ({ valor: v, rotulo: String(v) })) }],
  faixas: [],
};

const duas: Escala = {
  ...dor,
  id: "duas",
  itens: [
    { id: "a", texto: "Primeira?", opcoes: [{ valor: 0, rotulo: "Nunca" }, { valor: 1, rotulo: "Sempre" }] },
    { id: "b", texto: "Segunda?", opcoes: [{ valor: 0, rotulo: "Não" }, { valor: 2, rotulo: "Sim" }] },
  ],
};

describe("PerguntasEscala", () => {
  it("mostra uma pergunta por vez e envia as respostas só no fim", async () => {
    const usuario = userEvent.setup();
    const enviar = vi.fn().mockResolvedValue(null);
    render(<PerguntasEscala escala={duas} rotuloEnviar="Enviar respostas" aoEnviar={enviar} />);
    expect(screen.getByText("Primeira?")).toBeInTheDocument();
    expect(screen.queryByText("Segunda?")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Enviar respostas" })).not.toBeInTheDocument();
    await usuario.click(screen.getByRole("button", { name: "Sempre" }));
    expect(screen.getByText("Segunda?")).toBeInTheDocument();
    await usuario.click(screen.getByRole("button", { name: "Sim" }));
    await usuario.click(screen.getByRole("button", { name: "Enviar respostas" }));
    expect(enviar).toHaveBeenCalledWith({ a: 1, b: 2 });
  });

  it("permite voltar e trocar a resposta", async () => {
    const usuario = userEvent.setup();
    const enviar = vi.fn().mockResolvedValue(null);
    render(<PerguntasEscala escala={duas} rotuloEnviar="Enviar" aoEnviar={enviar} />);
    await usuario.click(screen.getByRole("button", { name: "Nunca" }));
    await usuario.click(screen.getByRole("button", { name: "Voltar" }));
    await usuario.click(screen.getByRole("button", { name: "Sempre" }));
    await usuario.click(screen.getByRole("button", { name: "Sim" }));
    await usuario.click(screen.getByRole("button", { name: "Enviar" }));
    expect(enviar).toHaveBeenCalledWith({ a: 1, b: 2 });
  });

  it("escala numérica mostra os números como botões e marca o escolhido", async () => {
    const usuario = userEvent.setup();
    render(<PerguntasEscala escala={dor} rotuloEnviar="Enviar" aoEnviar={vi.fn().mockResolvedValue(null)} />);
    const tres = screen.getByRole("button", { name: "3" });
    await usuario.click(tres);
    expect(screen.getByRole("button", { name: "3" })).toHaveAttribute("aria-pressed", "true");
  });

  it("mostra o erro devolvido e deixa tentar de novo", async () => {
    const usuario = userEvent.setup();
    const enviar = vi.fn().mockResolvedValueOnce("Link inválido ou expirado.").mockResolvedValueOnce(null);
    render(<PerguntasEscala escala={dor} rotuloEnviar="Enviar" aoEnviar={enviar} />);
    await usuario.click(screen.getByRole("button", { name: "2" }));
    await usuario.click(screen.getByRole("button", { name: "Enviar" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Link inválido ou expirado.");
    await usuario.click(screen.getByRole("button", { name: "Enviar" }));
    expect(enviar).toHaveBeenCalledTimes(2);
  });

  it("liga os botões à pergunta e leva o foco ao título quando a pergunta muda", async () => {
    const usuario = userEvent.setup();
    render(<PerguntasEscala escala={duas} rotuloEnviar="Enviar" aoEnviar={vi.fn().mockResolvedValue(null)} />);
    expect(screen.getByRole("group", { name: "Primeira?" })).toBeInTheDocument();
    await usuario.click(screen.getByRole("button", { name: "Sempre" }));
    expect(screen.getByRole("group", { name: "Segunda?" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Segunda?" })).toHaveFocus();
  });

  it("não rouba o foco na primeira pergunta", () => {
    render(<PerguntasEscala escala={duas} rotuloEnviar="Enviar" aoEnviar={vi.fn().mockResolvedValue(null)} />);
    expect(screen.getByRole("heading", { name: "Primeira?" })).not.toHaveFocus();
  });
});
