import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { AbaExercicios } from "@/app/(app)/pacientes/[id]/AbaExercicios";
import { FormPrograma } from "@/app/(app)/pacientes/[id]/programa/novo/FormPrograma";
import { ProgramaDoDia } from "@/app/p/[token]/ProgramaDoDia";
import type { ItemDoDia } from "@/lib/programa-servidor";

const item = (extra: Partial<ItemDoDia> = {}): ItemDoDia => ({
  id: "i1",
  nome: "Ponte",
  instrucoes: "Suba o quadril",
  cuidados: "Pare se doer",
  youtube_id: "dQw4w9WgXcQ",
  series: 3,
  repeticoes: 10,
  tempo_seg: null,
  carga: "2 kg",
  observacao: "devagar",
  ...extra,
});

describe("ProgramaDoDia", () => {
  const itens = [item(), item({ id: "i2", nome: "Prancha", youtube_id: null, cuidados: null, series: null, repeticoes: null, tempo_seg: 30, carga: null, observacao: null })];

  it("mostra cada exercício com a prescrição e o vídeo", () => {
    render(<ProgramaDoDia token="t" primeiroNome="Lourdes" nomePrograma="Fase 1" itens={itens} inicial={null} enviar={vi.fn()} />);
    expect(screen.getByRole("heading", { name: "Seus exercícios de hoje" })).toBeInTheDocument();
    expect(screen.getByText("Lourdes · Fase 1")).toBeInTheDocument();
    expect(screen.getByText("3 séries de 10 repetições · 2 kg")).toBeInTheDocument();
    expect(screen.getByText("30 segundos")).toBeInTheDocument();
    expect(screen.getByTitle("Vídeo: Ponte")).toBeInTheDocument();
    expect(screen.getByText("Pare se doer")).toBeInTheDocument();
  });

  it("o botão mantém o texto visível 'Fiz' (o nome acessível o contém) e o estado vai em aria-pressed", async () => {
    const usuario = userEvent.setup();
    render(<ProgramaDoDia token="t" primeiroNome="Lourdes" nomePrograma="Fase 1" itens={itens} inicial={null} enviar={vi.fn()} />);
    const botao = screen.getByRole("button", { name: "Fiz: Ponte" });
    expect(botao).toHaveTextContent(/^Fiz$/);
    await usuario.click(botao);
    expect(screen.getByRole("button", { name: "Fiz: Ponte" })).toHaveTextContent(/^Fiz$/);
    expect(screen.getByRole("button", { name: "Fiz: Ponte" })).toHaveAttribute("aria-pressed", "true");
  });

  it("os cuidados aparecem em destaque, não em texto apagado", () => {
    render(<ProgramaDoDia token="t" primeiroNome="Lourdes" nomePrograma="Fase 1" itens={itens} inicial={null} enviar={vi.fn()} />);
    expect(screen.getByText("Pare se doer")).not.toHaveClass("vazio");
  });

  it("marca o que foi feito, pergunta a dor e envia o dia", async () => {
    const usuario = userEvent.setup();
    const enviar = vi.fn().mockResolvedValue("ok");
    render(<ProgramaDoDia token="t" primeiroNome="Lourdes" nomePrograma="Fase 1" itens={itens} inicial={null} enviar={enviar} />);
    await usuario.click(screen.getByRole("button", { name: "Fiz: Ponte" }));
    expect(screen.getByRole("button", { name: "Fiz: Ponte" })).toHaveAttribute("aria-pressed", "true");
    await usuario.click(screen.getByRole("button", { name: /^4$/ }));
    await usuario.type(screen.getByLabelText("Comentário (opcional)"), "foi bem");
    await usuario.click(screen.getByRole("button", { name: "Salvar o dia" }));
    expect(enviar).toHaveBeenCalledWith("t", ["i1"], 4, "foi bem");
    expect(await screen.findByRole("status")).toHaveTextContent("Registrado. Bom trabalho, Lourdes.");
  });

  it("começa com o que já foi registrado hoje e deixa corrigir", async () => {
    const usuario = userEvent.setup();
    const enviar = vi.fn().mockResolvedValue("ok");
    render(<ProgramaDoDia token="t" primeiroNome="Lourdes" nomePrograma="Fase 1" itens={itens} inicial={{ itens_feitos: ["i2"], dor: 3, comentario: "ok" }} enviar={enviar} />);
    expect(screen.getByRole("button", { name: "Fiz: Prancha" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: /^3$/ })).toHaveAttribute("aria-pressed", "true");
    await usuario.click(screen.getByRole("button", { name: "Salvar o dia" }));
    expect(enviar).toHaveBeenCalledWith("t", ["i2"], 3, "ok");
  });

  it("só deixa salvar o dia depois de marcar um exercício ou informar a dor", async () => {
    const usuario = userEvent.setup();
    render(<ProgramaDoDia token="t" primeiroNome="Lourdes" nomePrograma="Fase 1" itens={itens} inicial={null} enviar={vi.fn().mockResolvedValue("ok")} />);
    expect(screen.getByRole("button", { name: "Salvar o dia" })).toBeDisabled();
    await usuario.click(screen.getByRole("button", { name: /^2$/ }));
    expect(screen.getByRole("button", { name: "Salvar o dia" })).toBeEnabled();
  });

  it("mostra erro quando o link deixou de valer", async () => {
    const usuario = userEvent.setup();
    render(<ProgramaDoDia token="t" primeiroNome="Lourdes" nomePrograma="Fase 1" itens={itens} inicial={null} enviar={vi.fn().mockResolvedValue("invalido")} />);
    await usuario.click(screen.getByRole("button", { name: "Fiz: Ponte" }));
    await usuario.click(screen.getByRole("button", { name: "Salvar o dia" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Link inválido ou expirado.");
  });
});

describe("AbaExercicios", () => {
  const programa = {
    id: "g1",
    nome: "Fase 1",
    observacoes: null,
    inicio: "2026-12-01",
    fim: null,
    dias_semana: [1, 3, 5],
    ativo: true,
    programa_itens: [{ id: "i1", ordem: 0, series: 3, repeticoes: 10, tempo_seg: null, carga: null, exercicios: { nome: "Ponte" } }],
    registros_execucao: [
      { data: "2026-12-07", dor: 4, comentario: "ok" },
      { data: "2026-12-09", dor: 3, comentario: null },
    ],
  };
  const base = { pacienteId: "p1", telefone: "5511987654321", primeiroNome: "Lourdes", modelo: "Olá, {primeiro_nome}! {link}", hoje: "2026-12-10", criarLink: vi.fn(), registrar: vi.fn(), encerrar: vi.fn() };

  it("sem programas, orienta e oferece criar", () => {
    render(<AbaExercicios {...base} programas={[]} />);
    expect(screen.getByText("Nenhum programa de exercícios ainda.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Novo programa" })).toHaveAttribute("href", "/pacientes/p1/programa/novo");
  });

  it("mostra a adesão da semana, a última dor e os exercícios", () => {
    render(<AbaExercicios {...base} programas={[programa]} />);
    const cartao = screen.getByRole("region", { name: "Programa Fase 1" });
    expect(within(cartao).getByText("Adesão da semana: 2 de 2 dias (100%)")).toBeInTheDocument();
    expect(within(cartao).getByText("Última dor informada: 3/10")).toBeInTheDocument();
    expect(within(cartao).getByText("Ponte")).toBeInTheDocument();
    expect(within(cartao).getByText("Seg, Qua, Sex")).toBeInTheDocument();
    expect(within(cartao).getByRole("button", { name: "Encerrar programa Fase 1" })).toBeInTheDocument();
  });

  it("programa encerrado aparece como tal, sem enviar link nem encerrar", () => {
    render(<AbaExercicios {...base} programas={[{ ...programa, ativo: false }]} />);
    expect(screen.getByText("Encerrado")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Encerrar programa/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Gerar link/ })).not.toBeInTheDocument();
  });
});

describe("FormPrograma", () => {
  const exercicios = [
    { id: "10000000-0000-4000-8000-000000000001", nome: "Ponte", regiao: "Quadril", objetivo: "forca", nivel: "iniciante", instrucoes: null, cuidados: null, youtube_id: null },
  ];

  it("monta o programa com dias e exercícios e envia o objeto completo", async () => {
    const usuario = userEvent.setup();
    const criar = vi.fn().mockResolvedValue({ ok: true, id: "g1" });
    render(<FormPrograma pacienteId="p1" hoje="2026-12-10" exercicios={exercicios} criar={criar} aoCriar={vi.fn()} />);
    await usuario.type(screen.getByLabelText("Nome do programa"), "Fase 1");
    await usuario.click(screen.getByRole("checkbox", { name: "Seg" }));
    await usuario.click(screen.getByRole("checkbox", { name: "Qua" }));
    await usuario.selectOptions(screen.getByLabelText("Exercício 1"), "Ponte");
    await usuario.type(screen.getByLabelText("Séries do exercício 1"), "3");
    await usuario.type(screen.getByLabelText("Repetições do exercício 1"), "10");
    await usuario.click(screen.getByRole("button", { name: "Criar programa" }));
    expect(criar).toHaveBeenCalledWith("p1", {
      nome: "Fase 1",
      observacoes: "",
      inicio: "2026-12-10",
      fim: null,
      dias_semana: [1, 3],
      itens: [{ exercicio_id: exercicios[0].id, series: 3, repeticoes: 10, tempo_seg: null, carga: "", observacao: "" }],
    });
  });

  it("mostra os erros devolvidos", async () => {
    const usuario = userEvent.setup();
    const criar = vi.fn().mockResolvedValue({ ok: false, erros: { nome: "Informe o nome do programa." } });
    render(<FormPrograma pacienteId="p1" hoje="2026-12-10" exercicios={exercicios} criar={criar} aoCriar={vi.fn()} />);
    await usuario.click(screen.getByRole("button", { name: "Criar programa" }));
    expect(await screen.findByText("Informe o nome do programa.")).toBeInTheDocument();
  });

  it("sem exercícios na biblioteca, orienta a cadastrar", () => {
    render(<FormPrograma pacienteId="p1" hoje="2026-12-10" exercicios={[]} criar={vi.fn()} aoCriar={vi.fn()} />);
    expect(screen.getByRole("link", { name: "Cadastrar exercício" })).toHaveAttribute("href", "/exercicios/novo");
  });
});
