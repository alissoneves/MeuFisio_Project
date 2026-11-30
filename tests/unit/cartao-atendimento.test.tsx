import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { CartaoAtendimento } from "@/app/(app)/agenda/CartaoAtendimento";
import type { AtendimentoComPaciente } from "@/lib/atendimentos";

function atendimento(extra: Partial<AtendimentoComPaciente> = {}): AtendimentoComPaciente {
  return {
    id: "at1",
    paciente_id: "p1",
    inicio: "2026-12-01T12:30:00Z",
    duracao_min: 50,
    tipo: "sessao",
    local: "domicilio",
    endereco: "R. Itapura, 412",
    status: "agendado",
    valor: null,
    observacoes: null,
    remarcacao_pedida_em: null,
    recorrencia_id: null,
    turma_id: null,
    reposicao_de: null,
    pacote_id: null,
    paciente: {
      id: "p1",
      nome: "Lourdes Pereira",
      telefone: null,
      logradouro: null,
      numero: null,
      bairro: null,
      cidade: null,
      uf: null,
    },
    ...extra,
  };
}

describe("CartaoAtendimento", () => {
  it("mostra a hora de São Paulo, o nome e leva ao detalhe", () => {
    render(<CartaoAtendimento a={atendimento()} segmento="domiciliar" />);
    const link = screen.getByRole("link");
    expect(link).toHaveAttribute("href", "/agenda/at1");
    expect(link).toHaveTextContent("09:30");
    expect(link).toHaveTextContent("Lourdes Pereira");
    expect(link).toHaveTextContent("Visita");
  });

  it.each(["agendado", "confirmado", "realizado", "faltou", "cancelado"] as const)("aplica a classe do status %s", (status) => {
    render(<CartaoAtendimento a={atendimento({ status })} segmento="clinica" />);
    expect(screen.getByRole("link")).toHaveClass(`status-${status}`);
  });

  it("realizado mostra o ícone de check; os outros não", () => {
    const { container, rerender } = render(<CartaoAtendimento a={atendimento({ status: "realizado" })} segmento="clinica" />);
    expect(container.querySelector("svg")).not.toBeNull();
    rerender(<CartaoAtendimento a={atendimento({ status: "confirmado" })} segmento="clinica" />);
    expect(container.querySelector("svg")).toBeNull();
  });

  it("avisa quando o paciente pediu para remarcar", () => {
    render(<CartaoAtendimento a={atendimento({ remarcacao_pedida_em: "2026-11-30T10:00:00Z" })} segmento="clinica" />);
    expect(screen.getByText("Pediu para remarcar")).toBeInTheDocument();
  });

  it("a versão compacta mostra só o primeiro nome", () => {
    render(<CartaoAtendimento a={atendimento()} segmento="clinica" compacto />);
    expect(screen.getByRole("link")).toHaveTextContent("Lourdes");
    expect(screen.getByRole("link")).not.toHaveTextContent("Pereira");
  });
});
