import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FormRelatorio } from "@/app/(app)/pacientes/[id]/relatorio/FormRelatorio";

const fetchFalso = vi.fn();

beforeEach(() => {
  vi.stubGlobal("fetch", fetchFalso);
  URL.createObjectURL = vi.fn(() => "blob:x");
  URL.revokeObjectURL = vi.fn();
  fetchFalso.mockReset();
});
afterEach(() => vi.unstubAllGlobals());

const pdf = (nome = "relatorio-x.pdf") =>
  new Response(new Blob(["%PDF-"]), { status: 200, headers: { "content-disposition": `attachment; filename="${nome}"` } });

describe("FormRelatorio", () => {
  it("envia o período, as seções marcadas e os textos; só inclui resumo e próximos passos se escritos", async () => {
    const usuario = userEvent.setup();
    fetchFalso.mockResolvedValue(pdf());
    render(<FormRelatorio pacienteId="p1" de="2026-11-01" ate="2026-11-30" />);
    await usuario.click(screen.getByRole("checkbox", { name: "Dor ao longo do período" }));
    await usuario.type(screen.getByLabelText("Resumo da evolução (opcional)"), "Melhorou");
    await usuario.click(screen.getByRole("button", { name: "Gerar PDF" }));
    await waitFor(() => expect(fetchFalso).toHaveBeenCalled());
    const [url, init] = fetchFalso.mock.calls[0];
    expect(url).toBe("/pacientes/p1/relatorio/pdf");
    const corpo = init.body as FormData;
    expect(corpo.get("de")).toBe("2026-11-01");
    expect(corpo.getAll("secoes")).toEqual(["identificacao", "avaliacoes", "adesao", "sessoes", "resumo"]);
    expect(corpo.get("resumo")).toBe("Melhorou");
  });

  it("mostra o erro do servidor na própria tela, sem perder o que foi digitado", async () => {
    const usuario = userEvent.setup();
    fetchFalso.mockResolvedValue(new Response(JSON.stringify({ erro: "O período pode ter no máximo um ano." }), { status: 400 }));
    render(<FormRelatorio pacienteId="p1" de="2026-11-01" ate="2026-11-30" />);
    await usuario.type(screen.getByLabelText("Resumo da evolução (opcional)"), "Texto que não pode sumir");
    await usuario.click(screen.getByRole("button", { name: "Gerar PDF" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("O período pode ter no máximo um ano.");
    expect(screen.getByLabelText("Resumo da evolução (opcional)")).toHaveValue("Texto que não pode sumir");
  });

  it("com tudo desmarcado e sem textos, pede ao servidor e mostra a recusa", async () => {
    const usuario = userEvent.setup();
    fetchFalso.mockResolvedValue(new Response(JSON.stringify({ erro: "Escolha ao menos uma seção." }), { status: 400 }));
    render(<FormRelatorio pacienteId="p1" de="2026-11-01" ate="2026-11-30" />);
    for (const nome of ["Identificação e queixa", "Avaliações (inicial e atual)", "Dor ao longo do período", "Adesão aos exercícios", "Número de sessões"]) {
      await usuario.click(screen.getByRole("checkbox", { name: nome }));
    }
    await usuario.click(screen.getByRole("button", { name: "Gerar PDF" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Escolha ao menos uma seção.");
    expect((fetchFalso.mock.calls[0][1].body as FormData).getAll("secoes")).toEqual([]);
  });

  it("falha de rede também vira mensagem", async () => {
    const usuario = userEvent.setup();
    fetchFalso.mockRejectedValue(new Error("offline"));
    render(<FormRelatorio pacienteId="p1" de="2026-11-01" ate="2026-11-30" />);
    await usuario.click(screen.getByRole("button", { name: "Gerar PDF" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Não foi possível gerar o PDF.");
  });
});
