import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AcoesIA } from "@/app/(app)/pacientes/[id]/AcoesIA";

const fetchFalso = vi.fn();
beforeEach(() => {
  vi.stubGlobal("fetch", fetchFalso);
  fetchFalso.mockReset();
});
afterEach(() => vi.unstubAllGlobals());

const ok = (texto: string) => new Response(JSON.stringify({ texto }), { status: 200 });

describe("AcoesIA", () => {
  it("resume o histórico: pede ao servidor só o id e o tipo, e mostra o texto com o aviso fixo", async () => {
    const usuario = userEvent.setup();
    fetchFalso.mockResolvedValue(ok("Paciente em melhora."));
    render(<AcoesIA pacienteId="p1" />);
    await usuario.click(screen.getByRole("button", { name: "Resumir histórico" }));
    expect(await screen.findByText("Paciente em melhora.")).toBeInTheDocument();
    const [url, init] = fetchFalso.mock.calls[0];
    expect(url).toBe("/api/ia/historico");
    expect(JSON.parse(init.body as string)).toEqual({ pacienteId: "p1", tipo: "resumo" });
    expect(screen.getByText("Sugestão gerada por IA. A decisão clínica é sua.")).toBeInTheDocument();
  });

  it("avisa que está consultando com um status (leitor de tela) enquanto espera", async () => {
    const usuario = userEvent.setup();
    let liberar: (r: Response) => void = () => {};
    fetchFalso.mockReturnValue(new Promise<Response>((r) => (liberar = r)));
    render(<AcoesIA pacienteId="p1" />);
    await usuario.click(screen.getByRole("button", { name: "Resumir histórico" }));
    expect(screen.getByRole("status")).toHaveTextContent("Consultando a IA…");
    liberar(ok("Pronto."));
    expect(await screen.findByText("Pronto.")).toBeInTheDocument();
  });

  it("sugerir objetivos e plano usa o tipo plano", async () => {
    const usuario = userEvent.setup();
    fetchFalso.mockResolvedValue(ok("Objetivo 1."));
    render(<AcoesIA pacienteId="p1" />);
    await usuario.click(screen.getByRole("button", { name: "Sugerir objetivos e plano" }));
    await screen.findByText("Objetivo 1.");
    expect(JSON.parse(fetchFalso.mock.calls[0][1].body as string).tipo).toBe("plano");
  });

  it("mostra a mensagem do servidor (sem chave, cota, sem dados) e destrava os botões", async () => {
    const usuario = userEvent.setup();
    fetchFalso.mockResolvedValue(new Response(JSON.stringify({ erro: "A IA não está configurada." }), { status: 503 }));
    render(<AcoesIA pacienteId="p1" />);
    await usuario.click(screen.getByRole("button", { name: "Resumir histórico" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("A IA não está configurada.");
    expect(screen.getByRole("button", { name: "Resumir histórico" })).toBeEnabled();
    expect(screen.queryByText("Sugestão gerada por IA. A decisão clínica é sua.")).not.toBeInTheDocument();
  });

  it("falha de rede vira mensagem; trocar de ação limpa o resultado anterior", async () => {
    const usuario = userEvent.setup();
    fetchFalso.mockResolvedValueOnce(ok("Resumo."));
    render(<AcoesIA pacienteId="p1" />);
    await usuario.click(screen.getByRole("button", { name: "Resumir histórico" }));
    await screen.findByText("Resumo.");
    fetchFalso.mockRejectedValueOnce(new Error("offline"));
    await usuario.click(screen.getByRole("button", { name: "Sugerir objetivos e plano" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Não foi possível consultar a IA agora.");
    expect(screen.queryByText("Resumo.")).not.toBeInTheDocument();
  });

  it("copia o texto para a área de transferência", async () => {
    const usuario = userEvent.setup();
    fetchFalso.mockResolvedValue(ok("Texto para copiar."));
    const escrever = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText: escrever }, configurable: true });
    render(<AcoesIA pacienteId="p1" />);
    await usuario.click(screen.getByRole("button", { name: "Resumir histórico" }));
    await screen.findByText("Texto para copiar.");
    await usuario.click(screen.getByRole("button", { name: "Copiar texto" }));
    await waitFor(() => expect(escrever).toHaveBeenCalledWith("Texto para copiar."));
    expect(await screen.findByText("Copiado.")).toBeInTheDocument();
  });
});
