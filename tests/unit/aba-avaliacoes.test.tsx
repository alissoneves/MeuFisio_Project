import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { AbaAvaliacoes } from "@/app/(app)/pacientes/[id]/AbaAvaliacoes";
import { EnviarQuestionario } from "@/app/(app)/pacientes/[id]/EnviarQuestionario";

const ponto = (id: string, total: number, variacao: number | null, criado_em: string) => ({
  id,
  escala_id: "end_dor",
  total,
  maximo: 10,
  faixa: "Dor moderada",
  origem: "paciente" as const,
  criado_em,
  variacao,
});

describe("AbaAvaliacoes", () => {
  const base = {
    pacienteId: "p1",
    telefone: "5511987654321",
    primeiroNome: "Lourdes",
    modelo: "Olá, {primeiro_nome}! {link}",
    escalas: [
      { id: "end_dor", nome: "Escala de dor", paciente: true },
      { id: "berg", nome: "Berg", paciente: false },
    ],
    criar: vi.fn(),
    registrar: vi.fn(),
  };

  it("sem avaliações, orienta e oferece aplicar", () => {
    render(<AbaAvaliacoes {...base} historico={[]} />);
    expect(screen.getByText("Nenhuma avaliação registrada ainda.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Aplicar Berg" })).toHaveAttribute("href", "/pacientes/p1/avaliar/berg");
    expect(screen.getByRole("link", { name: "Aplicar Escala de dor" })).toHaveAttribute("href", "/pacientes/p1/avaliar/end_dor");
  });

  it("mostra a evolução como tabela acessível, com a variação para a avaliação anterior", () => {
    render(
      <AbaAvaliacoes
        {...base}
        historico={[
          { escala_id: "end_dor", nome: "Escala de dor", pontos: [ponto("a", 8, null, "2026-12-01T15:00:00Z"), ponto("b", 3, -5, "2026-12-08T15:00:00Z")] },
        ]}
      />,
    );
    const tabela = screen.getByRole("table", { name: "Evolução: Escala de dor" });
    const linhas = within(tabela).getAllByRole("row");
    expect(linhas).toHaveLength(3); // cabeçalho + 2 avaliações
    expect(within(linhas[1]).getByText("8/10")).toBeInTheDocument();
    expect(within(linhas[2]).getByText("3/10")).toBeInTheDocument();
    expect(within(linhas[2]).getByText("−5")).toBeInTheDocument();
    expect(within(linhas[1]).getByText("Respondida pelo paciente")).toBeInTheDocument();
  });

  it("só oferece enviar ao paciente as escalas que ele responde", () => {
    render(<AbaAvaliacoes {...base} historico={[]} />);
    expect(screen.getAllByRole("button", { name: /Gerar link/ })).toHaveLength(1);
    expect(screen.getByRole("button", { name: "Gerar link: Escala de dor" })).toBeInTheDocument();
  });
});

describe("EnviarQuestionario", () => {
  const props = {
    pacienteId: "p1",
    escalaId: "end_dor",
    nomeEscala: "Escala de dor",
    telefone: "5511987654321",
    primeiroNome: "Lourdes",
    modelo: "Olá, {primeiro_nome}! Responda: {link}",
  };

  it("gera o link e oferece o envio no WhatsApp com o endereço completo, registrando o toque", async () => {
    const usuario = userEvent.setup();
    const criar = vi.fn().mockResolvedValue({ ok: true, caminho: "/q/abc123" });
    const registrar = vi.fn().mockResolvedValue(undefined);
    render(<EnviarQuestionario {...props} criar={criar} registrar={registrar} />);
    await usuario.click(screen.getByRole("button", { name: "Gerar link: Escala de dor" }));
    expect(criar).toHaveBeenCalledWith("p1", "end_dor");
    const link = await screen.findByRole("link", { name: "Enviar no WhatsApp" });
    const href = link.getAttribute("href")!;
    expect(href.startsWith("https://wa.me/5511987654321?text=")).toBe(true);
    expect(decodeURIComponent(href)).toContain(`Olá, Lourdes! Responda: ${window.location.origin}/q/abc123`);
    await usuario.click(link);
    expect(registrar).toHaveBeenCalledWith("p1", null, "questionario");
  });

  it("sem telefone não gera link e explica", () => {
    render(<EnviarQuestionario {...props} telefone={null} criar={vi.fn()} registrar={vi.fn()} />);
    expect(screen.getByRole("button", { name: "Gerar link: Escala de dor" })).toBeDisabled();
    expect(screen.getByText("Sem telefone cadastrado.")).toBeInTheDocument();
  });

  it("mostra o erro quando o link não pôde ser criado", async () => {
    const usuario = userEvent.setup();
    const criar = vi.fn().mockResolvedValue({ ok: false, erro: "Não foi possível salvar. Tente novamente." });
    render(<EnviarQuestionario {...props} criar={criar} registrar={vi.fn()} />);
    await usuario.click(screen.getByRole("button", { name: "Gerar link: Escala de dor" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Não foi possível salvar.");
  });
});
