import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { BotoesWhatsApp } from "@/app/(app)/agenda/[id]/BotoesWhatsApp";
import { MODELOS_PADRAO } from "@/lib/whatsapp";

const vars = { nome: "Lourdes Pereira", primeiro_nome: "Lourdes", data: "terça, 1 de dezembro", hora: "09:30", profissional: "Ana" };

function montar(extra: Partial<Parameters<typeof BotoesWhatsApp>[0]> = {}) {
  const registrar = vi.fn().mockResolvedValue(undefined);
  const gerarLink = vi.fn().mockResolvedValue({ ok: true, caminho: "/c/abc123" });
  render(
    <BotoesWhatsApp
      paciente={{ id: "p1", telefone: "5511987654321" }}
      atendimentoId="at1"
      modelos={MODELOS_PADRAO}
      vars={vars}
      registrar={registrar}
      gerarLink={gerarLink}
      {...extra}
    />,
  );
  return { registrar, gerarLink };
}

describe("BotoesWhatsApp", () => {
  it("o link de cada mensagem abre o wa.me com o texto renderizado, em nova aba", () => {
    montar();
    const link = screen.getByRole("link", { name: /Remarcação/ });
    const href = link.getAttribute("href")!;
    expect(href.startsWith("https://wa.me/5511987654321?text=")).toBe(true);
    const texto = decodeURIComponent(href.split("?text=")[1]);
    expect(texto).toContain("Olá, Lourdes!");
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", expect.stringContaining("noopener"));
  });

  it("confirmação e lembrete só abrem o WhatsApp depois de gerar o link, para a mensagem não sair sem ele", async () => {
    const usuario = userEvent.setup();
    montar();
    expect(screen.queryByRole("link", { name: /Lembrete/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Confirmação/ })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Lembrete/ })).toBeDisabled();
    expect(screen.getByRole("button", { name: /Confirmação/ })).toBeDisabled();
    expect(screen.getByRole("link", { name: /Estou a caminho/ })).toBeInTheDocument();
    await usuario.click(screen.getByRole("button", { name: "Gerar link de confirmação" }));
    const lembrete = await screen.findByRole("link", { name: /Lembrete/ });
    expect(decodeURIComponent(lembrete.getAttribute("href")!.split("?text=")[1])).toContain("/c/abc123");
  });

  it("um modelo sem {link} não depende do link gerado", () => {
    montar({ modelos: { ...MODELOS_PADRAO, lembrete: "Amanhã às {hora}, {primeiro_nome}" } });
    expect(screen.getByRole("link", { name: /Lembrete/ })).toBeInTheDocument();
  });

  it("tocar registra o envio com o tipo certo", () => {
    const { registrar } = montar();
    fireEvent.click(screen.getByRole("link", { name: /Estou a caminho/ }));
    expect(registrar).toHaveBeenCalledWith("p1", "at1", "a_caminho");
  });

  it("gerar o link de confirmação coloca a URL completa no texto", async () => {
    const usuario = userEvent.setup();
    const { gerarLink } = montar();
    await usuario.click(screen.getByRole("button", { name: "Gerar link de confirmação" }));
    await waitFor(() => expect(gerarLink).toHaveBeenCalledWith("at1"));
    await waitFor(() => {
      const href = screen.getByRole("link", { name: /Confirmação/ }).getAttribute("href")!;
      expect(decodeURIComponent(href.split("?text=")[1])).toContain(`${window.location.origin}/c/abc123`);
    });
  });

  it("sem telefone, os envios ficam desabilitados e explica o que fazer", () => {
    montar({ paciente: { id: "p1", telefone: null } });
    expect(screen.queryByRole("link", { name: /Lembrete/ })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Lembrete/ })).toBeDisabled();
    expect(screen.getByText("Cadastre o telefone do paciente para enviar mensagens.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Cadastrar telefone" })).toHaveAttribute("href", "/pacientes/p1/editar");
  });

  it("usa o modelo editado pela organização no lugar do padrão", () => {
    montar({ modelos: { ...MODELOS_PADRAO, a_caminho: "Chego já, {primeiro_nome}!" } });
    const href = screen.getByRole("link", { name: /Estou a caminho/ }).getAttribute("href")!;
    expect(decodeURIComponent(href.split("?text=")[1])).toBe("Chego já, Lourdes!");
  });
});
