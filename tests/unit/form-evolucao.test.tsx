import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

const refresh = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));

import { FormEvolucao } from "@/app/(app)/agenda/[id]/evolucao/FormEvolucao";
import type { EvolucaoCompleta } from "@/app/(app)/prontuario/acoes";
import { AVISO_IA } from "@/lib/ia/evolucao";

const SUGESTAO = {
  subjetivo: "Refere dor lombar 5/10.",
  objetivo: "",
  avaliacao: "Melhora parcial.",
  plano: "Manter cinesioterapia.",
  dor: 5,
  condutas: ["TENS", "Cinesioterapia"],
};

const semTranscritor = () => ({ suportado: false, iniciar: vi.fn(), parar: vi.fn() });

function montar(extra: Partial<Parameters<typeof FormEvolucao>[0]> = {}) {
  const salvar = vi.fn().mockResolvedValue({ ok: true, id: "at1" });
  const assinar = vi.fn().mockResolvedValue({ ok: true, id: "at1" });
  const adendo = vi.fn().mockResolvedValue({ ok: true, id: "e1" });
  render(
    <FormEvolucao
      atendimentoId="at1"
      evolucao={null}
      salvar={salvar}
      assinar={assinar}
      adendo={adendo}
      criarTranscritor={semTranscritor}
      {...extra}
    />,
  );
  return { salvar, assinar, adendo };
}

function respostaIA(status: number, corpo: unknown) {
  const f = vi.fn().mockResolvedValue({ ok: status < 400, status, json: async () => corpo });
  vi.stubGlobal("fetch", f);
  return f;
}

afterEach(() => vi.unstubAllGlobals());

const assinada: EvolucaoCompleta = {
  id: "e1",
  atendimento_id: "at1",
  paciente_id: "p1",
  subjetivo: "Dor 4/10",
  objetivo: "",
  avaliacao: "Melhor",
  plano: "Manter",
  dor: 4,
  condutas: ["TENS"],
  origem: "manual",
  assinada_em: "2026-12-01T13:00:00Z",
  adendos: [{ id: "d1", texto: "Correção: dor era 5/10", criado_em: "2026-12-02T10:00:00Z" }],
};

describe("FormEvolucao — rascunho", () => {
  it("tem os campos do SOAP, dor e condutas, e a IA só habilita com texto", async () => {
    const usuario = userEvent.setup();
    montar();
    for (const r of ["Subjetivo", "Objetivo", "Avaliação", "Plano", "Dor (0 a 10)", "Condutas (separe por vírgula)"]) {
      expect(screen.getByLabelText(r)).toBeInTheDocument();
    }
    const organizar = screen.getByRole("button", { name: "Organizar com IA" });
    expect(organizar).toBeDisabled();
    await usuario.type(screen.getByLabelText("Texto livre ou ditado"), "refere dor");
    expect(organizar).toBeEnabled();
  });

  it("Organizar com IA envia só a transcrição e o atendimento, preenche os campos e marca o que veio da IA", async () => {
    const usuario = userEvent.setup();
    montar();
    const f = respostaIA(200, { sugestao: SUGESTAO });
    await usuario.type(screen.getByLabelText("Texto livre ou ditado"), "refere dor lombar");
    await usuario.click(screen.getByRole("button", { name: "Organizar com IA" }));
    await waitFor(() => expect(screen.getByLabelText("Subjetivo")).toHaveValue("Refere dor lombar 5/10."));
    const [url, init] = f.mock.calls[0] as [string, { method: string; body: string }];
    expect(url).toBe("/api/ia/evolucao");
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body)).toEqual({ transcricao: "refere dor lombar", atendimentoId: "at1" });
    expect(screen.getByLabelText("Dor (0 a 10)")).toHaveValue(5);
    expect(screen.getByLabelText("Condutas (separe por vírgula)")).toHaveValue("TENS, Cinesioterapia");
    expect(screen.getByText(AVISO_IA)).toBeInTheDocument();
    // só os campos que a IA preencheu levam a marca (o Objetivo veio vazio)
    expect(screen.getAllByText("Sugerido pela IA")).toHaveLength(5);
  });

  it("a IA não apaga o que o profissional já escreveu quando devolve o campo vazio", async () => {
    const usuario = userEvent.setup();
    montar();
    respostaIA(200, { sugestao: { ...SUGESTAO, objetivo: "", dor: null, condutas: [] } });
    await usuario.type(screen.getByLabelText("Objetivo"), "Flexão limitada a 60 graus");
    await usuario.type(screen.getByLabelText("Dor (0 a 10)"), "7");
    await usuario.type(screen.getByLabelText("Condutas (separe por vírgula)"), "Liberação miofascial");
    await usuario.type(screen.getByLabelText("Texto livre ou ditado"), "x");
    await usuario.click(screen.getByRole("button", { name: "Organizar com IA" }));
    await screen.findByText(AVISO_IA);
    expect(screen.getByLabelText("Objetivo")).toHaveValue("Flexão limitada a 60 graus");
    expect(screen.getByLabelText("Dor (0 a 10)")).toHaveValue(7);
    expect(screen.getByLabelText("Condutas (separe por vírgula)")).toHaveValue("Liberação miofascial");
    expect(screen.getByLabelText("Subjetivo")).toHaveValue(SUGESTAO.subjetivo);
  });

  it("Desfazer sugestão devolve o que havia antes e tira as marcas", async () => {
    const usuario = userEvent.setup();
    montar();
    respostaIA(200, { sugestao: SUGESTAO });
    await usuario.type(screen.getByLabelText("Subjetivo"), "Meu texto");
    await usuario.type(screen.getByLabelText("Texto livre ou ditado"), "x");
    await usuario.click(screen.getByRole("button", { name: "Organizar com IA" }));
    await screen.findByText(AVISO_IA);
    expect(screen.getByLabelText("Subjetivo")).toHaveValue(SUGESTAO.subjetivo);
    await usuario.click(screen.getByRole("button", { name: "Desfazer sugestão" }));
    expect(screen.getByLabelText("Subjetivo")).toHaveValue("Meu texto");
    expect(screen.getByLabelText("Plano")).toHaveValue("");
    expect(screen.queryByText("Sugerido pela IA")).not.toBeInTheDocument();
    expect(screen.queryByText(AVISO_IA)).not.toBeInTheDocument();
  });

  it("editar um campo tira a marca dele e Aceitar sugestões tira todas", async () => {
    const usuario = userEvent.setup();
    montar();
    respostaIA(200, { sugestao: SUGESTAO });
    await usuario.type(screen.getByLabelText("Texto livre ou ditado"), "x");
    await usuario.click(screen.getByRole("button", { name: "Organizar com IA" }));
    await screen.findByText(AVISO_IA);
    await usuario.type(screen.getByLabelText("Subjetivo"), " Ajuste.");
    expect(screen.getAllByText("Sugerido pela IA")).toHaveLength(4);
    await usuario.click(screen.getByRole("button", { name: "Aceitar sugestões" }));
    expect(screen.queryByText("Sugerido pela IA")).not.toBeInTheDocument();
  });

  it("429, 503 e 502 mostram a mensagem da rota e mantêm o texto digitado", async () => {
    const usuario = userEvent.setup();
    montar();
    await usuario.type(screen.getByLabelText("Texto livre ou ditado"), "meu ditado");
    for (const [status, erro] of [
      [429, "Limite mensal de IA atingido."],
      [503, "A IA não está configurada. Preencha à mão."],
      [502, "A IA não devolveu um texto utilizável. Seu ditado foi mantido."],
    ] as const) {
      respostaIA(status, { erro });
      await usuario.click(screen.getByRole("button", { name: "Organizar com IA" }));
      expect(await screen.findByRole("alert")).toHaveTextContent(erro);
      expect(screen.getByLabelText("Texto livre ou ditado")).toHaveValue("meu ditado");
    }
  });

  it("falha de rede também vira mensagem e mantém o texto", async () => {
    const usuario = userEvent.setup();
    montar();
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
    await usuario.type(screen.getByLabelText("Texto livre ou ditado"), "ditado");
    await usuario.click(screen.getByRole("button", { name: "Organizar com IA" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Sem conexão com a IA. Seu ditado foi mantido.");
  });

  it("Salvar rascunho envia os campos e a origem ia quando veio da sugestão", async () => {
    const usuario = userEvent.setup();
    const { salvar } = montar();
    respostaIA(200, { sugestao: SUGESTAO });
    await usuario.type(screen.getByLabelText("Texto livre ou ditado"), "x");
    await usuario.click(screen.getByRole("button", { name: "Organizar com IA" }));
    await screen.findByText(AVISO_IA);
    await usuario.click(screen.getByRole("button", { name: "Salvar rascunho" }));
    await waitFor(() => expect(salvar).toHaveBeenCalledTimes(1));
    const [id, form] = salvar.mock.calls[0] as [string, FormData];
    expect(id).toBe("at1");
    expect(form.get("subjetivo")).toBe("Refere dor lombar 5/10.");
    expect(form.get("dor")).toBe("5");
    expect(form.get("condutas")).toBe("TENS, Cinesioterapia");
    expect(form.get("origem")).toBe("ia");
    expect(await screen.findByRole("status")).toHaveTextContent("Rascunho salvo.");
  });

  it("à mão a origem é manual", async () => {
    const usuario = userEvent.setup();
    const { salvar } = montar();
    await usuario.type(screen.getByLabelText("Subjetivo"), "dor");
    await usuario.click(screen.getByRole("button", { name: "Salvar rascunho" }));
    await waitFor(() => expect(salvar).toHaveBeenCalled());
    expect((salvar.mock.calls[0][1] as FormData).get("origem")).toBe("manual");
  });

  it("Assinar pede confirmação (a assinatura não se desfaz) e, se cancelar, não assina", async () => {
    const usuario = userEvent.setup();
    const confirmar = vi.spyOn(window, "confirm");
    const { assinar } = montar();
    confirmar.mockReturnValueOnce(false);
    await usuario.click(screen.getByRole("button", { name: "Assinar" }));
    expect(confirmar).toHaveBeenCalledWith(expect.stringContaining("adendo"));
    expect(assinar).not.toHaveBeenCalled();
    confirmar.mockReturnValueOnce(true);
    await usuario.click(screen.getByRole("button", { name: "Assinar" }));
    await waitFor(() => expect(assinar).toHaveBeenCalledTimes(1));
    confirmar.mockRestore();
  });

  it("Assinar mostra o erro do campo e, no sucesso, atualiza a página", async () => {
    const usuario = userEvent.setup();
    vi.spyOn(window, "confirm").mockReturnValue(true);
    const { assinar } = montar({
      assinar: vi
        .fn()
        .mockResolvedValueOnce({ ok: false, erros: { subjetivo: "Preencha ao menos um campo da evolução para assinar." } })
        .mockResolvedValueOnce({ ok: true, id: "at1" }),
    });
    void assinar;
    await usuario.click(screen.getByRole("button", { name: "Assinar" }));
    expect(await screen.findByText("Preencha ao menos um campo da evolução para assinar.")).toBeInTheDocument();
    await usuario.type(screen.getByLabelText("Plano"), "Manter");
    await usuario.click(screen.getByRole("button", { name: "Assinar" }));
    await waitFor(() => expect(refresh).toHaveBeenCalled());
    vi.mocked(window.confirm).mockRestore();
  });
});

describe("FormEvolucao — assinada", () => {
  it("fica somente leitura, mostra a assinatura e os adendos e não oferece assinar", () => {
    montar({ evolucao: assinada });
    expect(screen.queryByRole("button", { name: "Assinar" })).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Subjetivo")).not.toBeInTheDocument();
    expect(screen.getByText("Dor 4/10")).toBeInTheDocument();
    expect(screen.getByText(/Assinada em/)).toBeInTheDocument();
    expect(screen.getByText("Correção: dor era 5/10")).toBeInTheDocument();
  });

  it("o adendo vai para a ação com o id da evolução", async () => {
    const usuario = userEvent.setup();
    const { adendo } = montar({ evolucao: assinada });
    await usuario.type(screen.getByLabelText("Novo adendo"), "Outra correção");
    await usuario.click(screen.getByRole("button", { name: "Adicionar adendo" }));
    await waitFor(() => expect(adendo).toHaveBeenCalledTimes(1));
    const [id, form] = adendo.mock.calls[0] as [string, FormData];
    expect(id).toBe("e1");
    expect(form.get("texto")).toBe("Outra correção");
    await waitFor(() => expect(refresh).toHaveBeenCalled());
  });

  it("erro do adendo aparece como alerta", async () => {
    const usuario = userEvent.setup();
    montar({
      evolucao: assinada,
      adendo: vi.fn().mockResolvedValue({ ok: false, erros: { texto: "Escreva o adendo." } }),
    });
    await usuario.click(screen.getByRole("button", { name: "Adicionar adendo" }));
    expect(await screen.findByText("Escreva o adendo.")).toBeInTheDocument();
  });
});
