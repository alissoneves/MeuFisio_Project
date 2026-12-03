import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const refresh = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));

import { AnexosDoPaciente } from "@/app/(app)/pacientes/[id]/AnexosDoPaciente";
import { FormAnexo } from "@/app/(app)/pacientes/[id]/FormAnexo";

const fetchFalso = vi.fn();
beforeEach(() => {
  vi.stubGlobal("fetch", fetchFalso);
  fetchFalso.mockReset();
  refresh.mockReset();
});
afterEach(() => vi.unstubAllGlobals());

describe("AnexosDoPaciente", () => {
  it("sem anexos, orienta", () => {
    render(<AnexosDoPaciente pacienteId="p1" anexos={[]} />);
    expect(screen.getByText("Nenhum anexo ainda.")).toBeInTheDocument();
  });

  it("lista nome, data e tamanho, e abre o arquivo pela rota assinada em nova aba", () => {
    render(
      <AnexosDoPaciente
        pacienteId="p1"
        anexos={[{ id: "a1", nome: "Ressonância.pdf", tipo: "application/pdf", tamanho: 2_621_440, criado_em: "2026-12-01T15:00:00Z" }]}
      />,
    );
    const link = screen.getByRole("link", { name: "Abrir Ressonância.pdf" });
    expect(link).toHaveAttribute("href", "/pacientes/p1/anexos/a1");
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", expect.stringContaining("noopener"));
    expect(screen.getByText(/2,5 MB/)).toBeInTheDocument();
    expect(screen.getByText(/01\/12\/2026/)).toBeInTheDocument();
  });
});

describe("FormAnexo", () => {
  const arquivo = () => new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], "foto.png", { type: "image/png" });

  it("envia o arquivo escolhido e atualiza a ficha", async () => {
    const usuario = userEvent.setup();
    fetchFalso.mockResolvedValue(new Response(JSON.stringify({ id: "a1" }), { status: 201 }));
    render(<FormAnexo pacienteId="p1" />);
    await usuario.upload(screen.getByLabelText("Arquivo (foto ou PDF, até 4 MB)"), arquivo());
    await usuario.click(screen.getByRole("button", { name: "Anexar" }));
    await waitFor(() => expect(fetchFalso).toHaveBeenCalled());
    const [url, init] = fetchFalso.mock.calls[0];
    expect(url).toBe("/pacientes/p1/anexos");
    expect(init.method).toBe("POST");
    expect((init.body as FormData).get("arquivo")).toBeInstanceOf(File);
    await waitFor(() => expect(refresh).toHaveBeenCalled());
  });

  it("arquivo acima de 4 MB: avisa antes de gastar dados e não envia", async () => {
    const usuario = userEvent.setup();
    render(<FormAnexo pacienteId="p1" />);
    const grande = new File([new Uint8Array(4 * 1024 * 1024 + 1)], "foto.jpg", { type: "image/jpeg" });
    await usuario.upload(screen.getByLabelText("Arquivo (foto ou PDF, até 4 MB)"), grande);
    await usuario.click(screen.getByRole("button", { name: "Anexar" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("O arquivo passa de 4 MB. Reduza a foto ou envie um PDF menor.");
    expect(fetchFalso).not.toHaveBeenCalled();
  });

  it("confirma o envio e desativa o botão enquanto envia", async () => {
    const usuario = userEvent.setup();
    let liberar: (r: Response) => void = () => {};
    fetchFalso.mockReturnValue(new Promise<Response>((r) => (liberar = r)));
    render(<FormAnexo pacienteId="p1" />);
    await usuario.upload(screen.getByLabelText("Arquivo (foto ou PDF, até 4 MB)"), arquivo());
    await usuario.click(screen.getByRole("button", { name: "Anexar" }));
    expect(screen.getByRole("button", { name: "Enviando…" })).toBeDisabled();
    liberar(new Response(JSON.stringify({ id: "a1" }), { status: 201 }));
    expect(await screen.findByRole("status")).toHaveTextContent("Anexo enviado.");
  });

  it("o erro fica ligado ao campo (aria-invalid e aria-describedby)", async () => {
    const usuario = userEvent.setup();
    render(<FormAnexo pacienteId="p1" />);
    await usuario.click(screen.getByRole("button", { name: "Anexar" }));
    const alerta = await screen.findByRole("alert");
    const campo = screen.getByLabelText("Arquivo (foto ou PDF, até 4 MB)");
    expect(campo).toHaveAttribute("aria-invalid", "true");
    expect(campo.getAttribute("aria-describedby")).toBe(alerta.id);
  });

  it("sem arquivo escolhido, avisa e não envia", async () => {
    const usuario = userEvent.setup();
    render(<FormAnexo pacienteId="p1" />);
    await usuario.click(screen.getByRole("button", { name: "Anexar" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Escolha um arquivo.");
    expect(fetchFalso).not.toHaveBeenCalled();
  });

  it("mostra o erro do servidor e a falha de rede", async () => {
    const usuario = userEvent.setup();
    fetchFalso.mockResolvedValueOnce(new Response(JSON.stringify({ erro: "O arquivo passa de 4 MB." }), { status: 400 }));
    render(<FormAnexo pacienteId="p1" />);
    await usuario.upload(screen.getByLabelText("Arquivo (foto ou PDF, até 4 MB)"), arquivo());
    await usuario.click(screen.getByRole("button", { name: "Anexar" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("O arquivo passa de 4 MB.");
    expect(refresh).not.toHaveBeenCalled();
    fetchFalso.mockRejectedValueOnce(new Error("offline"));
    await usuario.click(screen.getByRole("button", { name: "Anexar" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Não foi possível anexar. Tente de novo.");
  });
});
