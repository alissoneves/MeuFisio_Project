import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { AlertaRedFlag } from "@/components/AlertaRedFlag";

describe("AlertaRedFlag", () => {
  it("sinal de alerta tem o título de alerta", () => {
    render(<AlertaRedFlag alerta={{ chave: "a.b", motivo: "M", orientacao: "O" }} aoEntender={() => {}} />);
    expect(screen.getByRole("alertdialog", { name: /sinal de alerta/i })).toBeInTheDocument();
  });

  it("aviso (não encaminha) tem título próprio", () => {
    render(<AlertaRedFlag alerta={{ chave: "a.b", motivo: "M", orientacao: "O", aviso: true }} aoEntender={() => {}} />);
    expect(screen.getByRole("alertdialog", { name: /antes de seguir/i })).toBeInTheDocument();
    expect(screen.queryByText(/sinal de alerta/i)).toBeNull();
  });
});
