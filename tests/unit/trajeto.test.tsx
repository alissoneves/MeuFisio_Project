import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { TrajetoDoDia } from "@/components/TrajetoDoDia";

const parada = (id: string, hora: string, inicio: string, status: string, nome = id) => ({
  id,
  hora,
  nome,
  status: status as never,
  inicio,
  duracaoMin: 50,
});

describe("TrajetoDoDia", () => {
  const agoraISO = "2026-12-01T12:40:00Z"; // 09:40 em São Paulo

  it("uma parada por atendimento, na ordem, com a hora e o nome", () => {
    render(
      <TrajetoDoDia
        agoraISO={agoraISO}
        paradas={[
          parada("a", "08:00", "2026-12-01T11:00:00Z", "realizado", "Jorge"),
          parada("b", "09:30", "2026-12-01T12:30:00Z", "confirmado", "Lourdes"),
          parada("c", "11:00", "2026-12-01T14:00:00Z", "agendado", "Marta"),
        ]}
      />,
    );
    const itens = screen.getAllByRole("listitem");
    expect(itens).toHaveLength(3);
    expect(itens[0]).toHaveTextContent("08:00");
    expect(itens[0]).toHaveTextContent("Jorge");
    expect(itens[2]).toHaveTextContent("Marta");
  });

  it("marca feita, próxima e futura", () => {
    render(
      <TrajetoDoDia
        agoraISO={agoraISO}
        paradas={[
          parada("a", "08:00", "2026-12-01T11:00:00Z", "realizado"),
          parada("b", "09:30", "2026-12-01T12:30:00Z", "confirmado"),
          parada("c", "11:00", "2026-12-01T14:00:00Z", "agendado"),
        ]}
      />,
    );
    const itens = screen.getAllByRole("listitem");
    expect(itens.map((i) => i.getAttribute("data-estado"))).toEqual(["feita", "proxima", "futura"]);
  });

  it("cancelado não vira próxima e fica riscado", () => {
    render(
      <TrajetoDoDia
        agoraISO={agoraISO}
        paradas={[parada("a", "11:00", "2026-12-01T14:00:00Z", "cancelado"), parada("b", "14:00", "2026-12-01T17:00:00Z", "agendado")]}
      />,
    );
    const itens = screen.getAllByRole("listitem");
    expect(itens.map((i) => i.getAttribute("data-estado"))).toEqual(["cancelada", "proxima"]);
  });

  it("cada parada leva ao detalhe do atendimento", () => {
    render(<TrajetoDoDia agoraISO={agoraISO} paradas={[parada("abc", "09:30", "2026-12-01T12:30:00Z", "agendado")]} />);
    expect(screen.getByRole("link")).toHaveAttribute("href", "/agenda/abc");
  });
});
