import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { Ditado } from "@/app/(app)/agenda/[id]/evolucao/Ditado";
import type { MotivoErro, Transcritor } from "@/lib/ia/transcricao";

function transcritorFalso(suportado = true) {
  const captura: { aoTexto?: (t: string, f: boolean) => void; aoErro?: (m: MotivoErro) => void; aoFim?: () => void } = {};
  const t: Transcritor = {
    suportado,
    iniciar: vi.fn((aoTexto, aoErro, aoFim) => {
      captura.aoTexto = aoTexto;
      captura.aoErro = aoErro;
      captura.aoFim = aoFim;
    }),
    parar: vi.fn(),
  };
  return { t, captura };
}

describe("Ditado", () => {
  it("sem suporte do navegador não mostra o botão", () => {
    const { t } = transcritorFalso(false);
    render(<Ditado aoTexto={vi.fn()} criar={() => t} />);
    expect(screen.queryByRole("button", { name: "Ditar" })).not.toBeInTheDocument();
  });

  it("avisa que o navegador processa a voz", () => {
    const { t } = transcritorFalso();
    render(<Ditado aoTexto={vi.fn()} criar={() => t} />);
    expect(screen.getByText(/serviço de voz do seu navegador/)).toBeInTheDocument();
  });

  it("Ditar liga, repassa o texto e Parar desliga", async () => {
    const usuario = userEvent.setup();
    const { t, captura } = transcritorFalso();
    const aoTexto = vi.fn();
    const aoIniciar = vi.fn();
    render(<Ditado aoTexto={aoTexto} aoIniciar={aoIniciar} criar={() => t} />);
    await usuario.click(screen.getByRole("button", { name: "Ditar" }));
    expect(t.iniciar).toHaveBeenCalled();
    expect(aoIniciar).toHaveBeenCalled();
    act(() => captura.aoTexto!("paciente refere dor", false));
    expect(aoTexto).toHaveBeenCalledWith("paciente refere dor");
    await usuario.click(screen.getByRole("button", { name: "Parar" }));
    expect(t.parar).toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Ditar" })).toBeInTheDocument();
  });

  it("explica a permissão negada e volta para Ditar", async () => {
    const usuario = userEvent.setup();
    const { t, captura } = transcritorFalso();
    render(<Ditado aoTexto={vi.fn()} criar={() => t} />);
    await usuario.click(screen.getByRole("button", { name: "Ditar" }));
    act(() => captura.aoErro!("permissao"));
    expect(screen.getByRole("alert")).toHaveTextContent("Permita o uso do microfone no navegador para ditar.");
    expect(screen.getByRole("button", { name: "Ditar" })).toBeInTheDocument();
  });

  it("explica quando não ouviu nada e quando o ditado está indisponível", async () => {
    const usuario = userEvent.setup();
    const { t, captura } = transcritorFalso();
    render(<Ditado aoTexto={vi.fn()} criar={() => t} />);
    await usuario.click(screen.getByRole("button", { name: "Ditar" }));
    act(() => captura.aoErro!("sem-fala"));
    expect(screen.getByRole("alert")).toHaveTextContent("Não ouvi nada. Tente de novo.");
    await usuario.click(screen.getByRole("button", { name: "Ditar" }));
    act(() => captura.aoErro!("indisponivel"));
    expect(screen.getByRole("alert")).toHaveTextContent("O ditado não está disponível agora. Digite o texto.");
  });

  it("quando o navegador encerra sozinho, volta para Ditar em vez de ficar preso em Parar", async () => {
    const usuario = userEvent.setup();
    const { t, captura } = transcritorFalso();
    render(<Ditado aoTexto={vi.fn()} criar={() => t} />);
    await usuario.click(screen.getByRole("button", { name: "Ditar" }));
    expect(screen.getByRole("button", { name: "Parar" })).toBeInTheDocument();
    act(() => captura.aoFim!());
    expect(screen.getByRole("button", { name: "Ditar" })).toBeInTheDocument();
  });

  it("para o ditado ao sair da tela", async () => {
    const usuario = userEvent.setup();
    const { t } = transcritorFalso();
    const { unmount } = render(<Ditado aoTexto={vi.fn()} criar={() => t} />);
    await usuario.click(screen.getByRole("button", { name: "Ditar" }));
    unmount();
    expect(t.parar).toHaveBeenCalled();
  });
});
