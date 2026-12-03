import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

const push = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, refresh: vi.fn() }) }));

import { AbaAvaliacoes } from "@/app/(app)/pacientes/[id]/AbaAvaliacoes";
import { FormFicha } from "@/app/(app)/pacientes/[id]/ficha/[modeloId]/FormFicha";
import { HistoricoFichas } from "@/app/(app)/pacientes/[id]/HistoricoFichas";
import { MSG_SEM_REDE } from "@/lib/mensagens";

const modelo = {
  id: "m1",
  nome: "Medidas do joelho",
  campos: [
    { id: "c1", rotulo: "Flexão", tipo: "numero" as const, unidade: "graus" },
    { id: "c2", rotulo: "Dor", tipo: "nota" as const },
    { id: "c3", rotulo: "Observação", tipo: "texto" as const },
    { id: "c4", rotulo: "Edema", tipo: "sim_nao" as const },
  ],
};

describe("FormFicha", () => {
  it("um campo para cada tipo e envia os valores digitados", async () => {
    const preencher = vi.fn().mockResolvedValue({ ok: true, id: "f1" });
    render(<FormFicha pacienteId="p1" modelo={modelo} preencher={preencher} />);
    await userEvent.type(screen.getByLabelText("Flexão (graus)"), "110,5");
    await userEvent.selectOptions(screen.getByLabelText("Dor"), "6");
    await userEvent.type(screen.getByLabelText("Observação"), "sem dor ao andar");
    await userEvent.selectOptions(screen.getByLabelText("Edema"), "sim");
    await userEvent.click(screen.getByRole("button", { name: "Salvar ficha" }));
    expect(preencher).toHaveBeenCalledWith("p1", "m1", { c1: "110,5", c2: "6", c3: "sem dor ao andar", c4: "sim" });
    expect(push).toHaveBeenCalledWith("/pacientes/p1?aba=avaliacoes");
  });

  it("erro por campo com aria-invalid; mantém o que foi digitado", async () => {
    const preencher = vi.fn().mockResolvedValue({ ok: false, erros: { c2: "Use um número inteiro de 0 a 10." } });
    render(<FormFicha pacienteId="p1" modelo={modelo} preencher={preencher} />);
    await userEvent.type(screen.getByLabelText("Observação"), "texto");
    await userEvent.click(screen.getByRole("button", { name: "Salvar ficha" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Use um número inteiro de 0 a 10.");
    expect(screen.getByLabelText("Dor")).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByLabelText("Observação")).toHaveValue("texto");
  });

  it("sem rede destrava o botão e avisa", async () => {
    const preencher = vi.fn().mockRejectedValue(new Error("Failed to fetch"));
    render(<FormFicha pacienteId="p1" modelo={modelo} preencher={preencher} />);
    await userEvent.type(screen.getByLabelText("Observação"), "x");
    await userEvent.click(screen.getByRole("button", { name: "Salvar ficha" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(MSG_SEM_REDE);
    expect(screen.getByRole("button", { name: "Salvar ficha" })).toBeEnabled();
  });
});

describe("HistoricoFichas", () => {
  it("avisa quando não há fichas", () => {
    render(<HistoricoFichas fichas={[]} />);
    expect(screen.getByText("Nenhuma ficha preenchida ainda.")).toBeInTheDocument();
  });

  it("mostra data, nome do modelo e cada campo com a unidade; sim/não e vazio legíveis", () => {
    render(
      <HistoricoFichas
        fichas={[
          {
            id: "f1",
            nome_modelo: "Medidas do joelho",
            criado_em: "2026-12-03T15:00:00Z",
            campos: [
              { rotulo: "Flexão", tipo: "numero", unidade: "graus", valor: 110.5 },
              { rotulo: "Edema", tipo: "sim_nao", valor: false },
              { rotulo: "Observação", tipo: "texto", valor: null },
            ],
          },
        ]}
      />,
    );
    const item = screen.getByText("Medidas do joelho").closest("li")!;
    expect(within(item).getByText(/quinta-feira|quinta/i)).toBeInTheDocument();
    expect(within(item).getByText("Flexão: 110,5 graus")).toBeInTheDocument();
    expect(within(item).getByText("Edema: Não")).toBeInTheDocument();
    expect(within(item).getByText("Observação: —")).toBeInTheDocument();
  });
});

describe("AbaAvaliacoes com fichas", () => {
  const base = { pacienteId: "p1", telefone: null, primeiroNome: "Ana", modelo: "", historico: [], escalas: [], criar: vi.fn(), registrar: vi.fn() };

  it("oferece 'Preencher' para cada ficha ativa, apontando para a tela de preenchimento", () => {
    render(<AbaAvaliacoes {...base} modelosFicha={[{ id: "m1", nome: "Medidas do joelho" }]} fichas={[]} />);
    expect(screen.getByRole("link", { name: "Preencher Medidas do joelho" })).toHaveAttribute("href", "/pacientes/p1/ficha/m1");
  });

  it("sem fichas criadas, orienta a criar em Mais", () => {
    render(<AbaAvaliacoes {...base} modelosFicha={[]} fichas={[]} />);
    expect(screen.getByRole("link", { name: "Criar fichas" })).toHaveAttribute("href", "/mais/fichas");
  });
});
