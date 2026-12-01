import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

const refresh = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));

import { AbaFinanceiro } from "@/app/(app)/pacientes/[id]/AbaFinanceiro";
import { FormPacote } from "@/app/(app)/pacientes/[id]/pacote/novo/FormPacote";
import { CobrarWhatsApp } from "@/app/(app)/financeiro/CobrarWhatsApp";
import { FluxoSemanal } from "@/app/(app)/financeiro/FluxoSemanal";
import { FormLancamento } from "@/app/(app)/financeiro/FormLancamento";
import { ListaLancamentos } from "@/app/(app)/financeiro/ListaLancamentos";
import { ResumoMes } from "@/app/(app)/financeiro/ResumoMes";
import type { Lancamento } from "@/lib/financeiro";

const dinheiro = (v: string) => new RegExp(`R\\$\\s*${v.replace(".", "\\.")}`);

function lanc(extra: Partial<Lancamento> = {}): Lancamento {
  return {
    id: "l1",
    tipo: "receita",
    descricao: "Atendimento",
    valor: 120,
    vencimento: "2026-12-12",
    pago_em: null,
    forma: null,
    cancelado_em: null,
    ...extra,
  };
}

describe("ResumoMes", () => {
  it("mostra os cinco valores em reais", () => {
    render(<ResumoMes resumo={{ recebido: 200, aReceber: 270, emAtraso: 70, despesas: 60, resultado: 140 }} />);
    for (const [rotulo, valor] of [["Recebido", "200,00"], ["A receber", "270,00"], ["Em atraso", "70,00"], ["Despesas", "60,00"], ["Resultado", "140,00"]]) {
      const cartao = screen.getByText(rotulo).closest("div")!;
      expect(within(cartao).getByText(dinheiro(valor))).toBeInTheDocument();
    }
  });

  it("o resultado lidera o resumo (primeiro e em destaque); os outros quatro são compactos", () => {
    render(<ResumoMes resumo={{ recebido: 200, aReceber: 270, emAtraso: 70, despesas: 60, resultado: 140 }} />);
    const cartoes = screen.getAllByText(/^(Recebido|A receber|Em atraso|Despesas|Resultado)$/).map((e) => e.closest("div")!);
    expect(cartoes[0]).toHaveTextContent("Resultado");
    expect(cartoes[0]).toHaveClass("destaque");
    expect(cartoes.slice(1).some((c) => c.classList.contains("destaque"))).toBe(false);
  });

  it("resultado negativo recebe a marca de negativo", () => {
    render(<ResumoMes resumo={{ recebido: 0, aReceber: 0, emAtraso: 0, despesas: 90, resultado: -90 }} />);
    expect(screen.getByText("Resultado").closest("div")).toHaveClass("negativo");
  });
});

describe("FluxoSemanal", () => {
  it("tem uma tabela com legenda e uma linha por semana", () => {
    render(
      <FluxoSemanal
        semanas={[
          { inicio: "2026-11-30", realizado: 70, previsto: 0 },
          { inicio: "2026-12-07", realizado: 0, previsto: 320 },
        ]}
      />,
    );
    expect(screen.getByRole("table", { name: "Fluxo de caixa por semana" })).toBeInTheDocument();
    expect(screen.getAllByRole("row")).toHaveLength(3);
    expect(screen.getByText("30/11 a 06/12")).toBeInTheDocument();
    expect(screen.getByText(dinheiro("70,00"))).toBeInTheDocument();
    expect(screen.getByText(dinheiro("320,00"))).toBeInTheDocument();
  });

  it("sem movimento explica", () => {
    render(<FluxoSemanal semanas={[]} />);
    expect(screen.getByText("Sem movimento neste mês.")).toBeInTheDocument();
  });
});

describe("ListaLancamentos", () => {
  const montar = (l: Lancamento[], extra: Partial<Parameters<typeof ListaLancamentos>[0]> = {}) => {
    const marcarPago = vi.fn().mockResolvedValue({ ok: true, id: "l1" });
    const desfazer = vi.fn().mockResolvedValue(undefined);
    const cancelar = vi.fn().mockResolvedValue(undefined);
    render(<ListaLancamentos lancamentos={l} hoje="2026-12-15" marcarPago={marcarPago} desfazer={desfazer} cancelar={cancelar} {...extra} />);
    return { marcarPago, desfazer, cancelar };
  };

  it("se a ação falha com exceção ou erro, mostra a mensagem e destrava os botões", async () => {
    const usuario = userEvent.setup();
    const { desfazer } = montar([lanc({ pago_em: "2026-12-02", forma: "pix" })], {
      desfazer: vi.fn().mockRejectedValue(new Error("offline")),
    });
    expect(desfazer).toBeDefined();
    await usuario.click(screen.getByRole("button", { name: "Desfazer pagamento" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Não foi possível concluir. Tente novamente.");
    expect(screen.getByRole("button", { name: "Desfazer pagamento" })).toBeEnabled();
  });

  it("mostra o erro devolvido por desfazer", async () => {
    const usuario = userEvent.setup();
    montar([lanc({ pago_em: "2026-12-02", forma: "pix" })], {
      desfazer: vi.fn().mockResolvedValue({ erro: "Não foi possível desfazer. Tente novamente." }),
    });
    await usuario.click(screen.getByRole("button", { name: "Desfazer pagamento" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Não foi possível desfazer.");
  });

  it("sem lançamentos orienta", () => {
    montar([]);
    expect(screen.getByText("Nenhum lançamento neste mês.")).toBeInTheDocument();
  });

  it("cada lançamento tem o selo da situação", () => {
    montar([
      lanc({ id: "a", descricao: "Aberta", vencimento: "2026-12-20" }),
      lanc({ id: "b", descricao: "Atrasada", vencimento: "2026-12-10" }),
      lanc({ id: "c", descricao: "Paga", pago_em: "2026-12-02", forma: "pix" }),
      lanc({ id: "d", descricao: "Cancelada", cancelado_em: "2026-12-03T10:00:00Z" }),
    ]);
    const linha = (nome: string) => screen.getByText(nome).closest("li")!;
    expect(within(linha("Aberta")).getByText("Aberto")).toBeInTheDocument();
    expect(within(linha("Atrasada")).getByText("Em atraso")).toBeInTheDocument();
    expect(within(linha("Paga")).getByText("Pago")).toBeInTheDocument();
    expect(within(linha("Cancelada")).getByText("Cancelado")).toBeInTheDocument();
    expect(within(linha("Cancelada")).queryByRole("button")).not.toBeInTheDocument();
  });

  it("Marcar pago envia a forma e a data de hoje e atualiza a página", async () => {
    const usuario = userEvent.setup();
    const { marcarPago } = montar([lanc()]);
    await usuario.click(screen.getByRole("button", { name: "Marcar pago" }));
    await usuario.selectOptions(screen.getByLabelText("Forma de pagamento"), "Pix");
    await usuario.click(screen.getByRole("button", { name: "Confirmar pagamento" }));
    await waitFor(() => expect(marcarPago).toHaveBeenCalledTimes(1));
    const [id, form] = marcarPago.mock.calls[0] as [string, FormData];
    expect(id).toBe("l1");
    expect(form.get("forma")).toBe("pix");
    expect(form.get("pago_em")).toBe("2026-12-15");
    await waitFor(() => expect(refresh).toHaveBeenCalled());
  });

  it("erro ao marcar pago aparece como alerta", async () => {
    const usuario = userEvent.setup();
    montar([lanc()], { marcarPago: vi.fn().mockResolvedValue({ ok: false, erros: { forma: "Escolha a forma de pagamento." } }) });
    await usuario.click(screen.getByRole("button", { name: "Marcar pago" }));
    await usuario.click(screen.getByRole("button", { name: "Confirmar pagamento" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Escolha a forma de pagamento.");
  });

  it("lançamento pago oferece desfazer", async () => {
    const usuario = userEvent.setup();
    const { desfazer } = montar([lanc({ pago_em: "2026-12-02", forma: "pix" })]);
    await usuario.click(screen.getByRole("button", { name: "Desfazer pagamento" }));
    await waitFor(() => expect(desfazer).toHaveBeenCalledWith("l1"));
  });

  it("cancelar pede confirmação antes de agir", async () => {
    const usuario = userEvent.setup();
    const { cancelar } = montar([lanc()]);
    await usuario.click(screen.getByRole("button", { name: "Cancelar lançamento" }));
    expect(cancelar).not.toHaveBeenCalled();
    await usuario.click(screen.getByRole("button", { name: "Confirmar cancelamento" }));
    await waitFor(() => expect(cancelar).toHaveBeenCalledWith("l1"));
  });
});

describe("FormLancamento", () => {
  const cats = [
    { id: "c1", nome: "Atendimentos", tipo: "receita" },
    { id: "c2", nome: "Aluguel", tipo: "despesa" },
    { id: "c3", nome: "Outros", tipo: "ambas" },
  ];

  it("tem os campos e filtra as categorias pelo tipo", async () => {
    const usuario = userEvent.setup();
    render(<FormLancamento categorias={cats} hoje="2026-12-15" acao={vi.fn()} />);
    for (const r of ["Tipo", "Descrição", "Valor", "Vencimento", "Categoria"]) expect(screen.getByLabelText(r)).toBeInTheDocument();
    expect(screen.getByLabelText("Vencimento")).toHaveValue("2026-12-15");
    expect(screen.queryByRole("option", { name: "Aluguel" })).not.toBeInTheDocument();
    await usuario.selectOptions(screen.getByLabelText("Tipo"), "Despesa");
    expect(screen.getByRole("option", { name: "Aluguel" })).toBeInTheDocument();
    expect(screen.queryByRole("option", { name: "Atendimentos" })).not.toBeInTheDocument();
    expect(screen.getByRole("option", { name: "Outros" })).toBeInTheDocument();
  });

  it("Já foi pago revela a data e a forma", async () => {
    const usuario = userEvent.setup();
    render(<FormLancamento categorias={cats} hoje="2026-12-15" acao={vi.fn()} />);
    expect(screen.queryByLabelText("Forma de pagamento")).not.toBeInTheDocument();
    await usuario.click(screen.getByLabelText("Já foi pago"));
    expect(screen.getByLabelText("Forma de pagamento")).toBeInTheDocument();
    expect(screen.getByLabelText("Data do pagamento")).toHaveValue("2026-12-15");
  });

  it("envia os campos e mostra os erros por campo", async () => {
    const usuario = userEvent.setup();
    const acao = vi.fn().mockResolvedValue({ ok: false, erros: { valor: "Informe um valor maior que zero." } });
    render(<FormLancamento categorias={cats} hoje="2026-12-15" acao={acao} />);
    await usuario.type(screen.getByLabelText("Descrição"), "Avaliação");
    await usuario.type(screen.getByLabelText("Valor"), "150");
    await usuario.click(screen.getByRole("button", { name: "Salvar lançamento" }));
    await waitFor(() => expect(acao).toHaveBeenCalledTimes(1));
    const f = acao.mock.calls[0][0] as FormData;
    expect(f.get("descricao")).toBe("Avaliação");
    expect(f.get("valor")).toBe("150");
    expect(f.get("tipo")).toBe("receita");
    expect(await screen.findByText("Informe um valor maior que zero.")).toBeInTheDocument();
    expect(screen.getByLabelText("Valor")).toHaveAttribute("aria-invalid", "true");
  });
});

describe("CobrarWhatsApp", () => {
  const devedor = {
    paciente_id: "p1",
    nome: "Lourdes Pereira",
    telefone: "5511987654321",
    total: 270,
    vencido: 270,
    emAtraso: true,
    itens: [lanc()],
  };

  it("monta o link do wa.me com o modelo da cobrança e o valor, e registra o envio ao tocar", () => {
    const registrar = vi.fn().mockResolvedValue(undefined);
    render(<CobrarWhatsApp devedor={devedor} modelo="Olá, {primeiro_nome}! Falta {valor}." registrar={registrar} />);
    const link = screen.getByRole("link", { name: "Cobrar no WhatsApp" });
    const href = link.getAttribute("href")!;
    expect(href.startsWith("https://wa.me/5511987654321?text=")).toBe(true);
    expect(decodeURIComponent(href.split("?text=")[1])).toMatch(/^Olá, Lourdes! Falta R\$\s270,00\.$/);
    expect(link).toHaveAttribute("target", "_blank");
    fireEvent.click(link);
    expect(registrar).toHaveBeenCalledWith("p1");
    expect(screen.getByText("Em atraso")).toBeInTheDocument();
    expect(screen.getByText(dinheiro("270,00"))).toBeInTheDocument();
  });

  it("a mensagem cobra só o vencido, nunca as parcelas que ainda não venceram", () => {
    render(<CobrarWhatsApp devedor={{ ...devedor, total: 1100, vencido: 100 }} modelo="Falta {valor}." registrar={vi.fn()} />);
    const href = screen.getByRole("link", { name: "Cobrar no WhatsApp" }).getAttribute("href")!;
    expect(decodeURIComponent(href.split("?text=")[1])).toMatch(/^Falta R\$\s100,00\.$/);
  });

  it("sem nada vencido, não oferece a cobrança", () => {
    render(<CobrarWhatsApp devedor={{ ...devedor, total: 1100, vencido: 0, emAtraso: false }} modelo="x" registrar={vi.fn()} />);
    expect(screen.queryByRole("link", { name: "Cobrar no WhatsApp" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Cobrar no WhatsApp" })).toBeDisabled();
    expect(screen.getByText("Nada vencido ainda.")).toBeInTheDocument();
  });

  it("sem telefone, o botão fica desabilitado e explica", () => {
    render(<CobrarWhatsApp devedor={{ ...devedor, telefone: null }} modelo="x" registrar={vi.fn()} />);
    expect(screen.queryByRole("link", { name: "Cobrar no WhatsApp" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Cobrar no WhatsApp" })).toBeDisabled();
    expect(screen.getByText("Sem telefone cadastrado.")).toBeInTheDocument();
  });
});

describe("AbaFinanceiro", () => {
  it("sem nada, orienta e oferece vender pacote", () => {
    render(<AbaFinanceiro pacienteId="p1" pacotes={[]} aReceber={[]} desativar={vi.fn()} />);
    expect(screen.getByText("Nenhum pacote vendido.")).toBeInTheDocument();
    expect(screen.getByText("Nada a receber deste paciente.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Vender pacote" })).toHaveAttribute("href", "/pacientes/p1/pacote/novo");
  });

  it("mostra o saldo do pacote e o total a receber", () => {
    render(
      <AbaFinanceiro
        pacienteId="p1"
        pacotes={[{ id: "k1", nome: "Pacote 10", sessoes_total: 10, sessoes_usadas: 3, saldo: 7, valor: 800, ativo: true }]}
        aReceber={[lanc({ valor: 100 }), lanc({ id: "l2", valor: 50.5 })]}
        desativar={vi.fn()}
      />,
    );
    expect(screen.getByText("Pacote 10")).toBeInTheDocument();
    expect(screen.getByText("7 de 10 sessões")).toBeInTheDocument();
    expect(screen.getByText(/A receber: R\$\s150,50/)).toBeInTheDocument();
  });

  it("pacote esgotado ou inativo aparece como tal", () => {
    render(
      <AbaFinanceiro
        pacienteId="p1"
        pacotes={[
          { id: "k1", nome: "Cheio", sessoes_total: 5, sessoes_usadas: 5, saldo: 0, valor: 1, ativo: true },
          { id: "k2", nome: "Velho", sessoes_total: 5, sessoes_usadas: 1, saldo: 4, valor: 1, ativo: false },
        ]}
        aReceber={[]}
        desativar={vi.fn()}
      />,
    );
    expect(screen.getByText("Esgotado")).toBeInTheDocument();
    expect(screen.getByText("Inativo")).toBeInTheDocument();
  });

  it("oferece desativar só o pacote ativo com saldo", () => {
    render(
      <AbaFinanceiro
        pacienteId="p1"
        pacotes={[
          { id: "k1", nome: "Ativo", sessoes_total: 5, sessoes_usadas: 1, saldo: 4, valor: 1, ativo: true },
          { id: "k2", nome: "Velho", sessoes_total: 5, sessoes_usadas: 1, saldo: 4, valor: 1, ativo: false },
        ]}
        aReceber={[]}
        desativar={vi.fn()}
      />,
    );
    expect(screen.getAllByRole("button", { name: /Desativar pacote/ })).toHaveLength(1);
    expect(screen.getByRole("button", { name: "Desativar pacote Ativo" })).toBeInTheDocument();
  });
});

describe("FormPacote", () => {
  it("mostra o valor das parcelas, com o resto na primeira, e envia os campos", async () => {
    const usuario = userEvent.setup();
    const acao = vi.fn().mockResolvedValue({ ok: false, erros: { nome: "Informe o nome do pacote." } });
    render(<FormPacote hoje="2026-12-15" acao={acao} />);
    await usuario.type(screen.getByLabelText("Nome do pacote"), "Pacote 10");
    await usuario.type(screen.getByLabelText("Quantidade de sessões"), "10");
    await usuario.type(screen.getByLabelText("Valor total"), "100");
    await usuario.selectOptions(screen.getByLabelText("Parcelas"), "3");
    expect(screen.getByText(/1ª de R\$\s33,34/)).toBeInTheDocument();
    expect(screen.getByText(/2 de R\$\s33,33/)).toBeInTheDocument();
    await usuario.click(screen.getByRole("button", { name: "Vender pacote" }));
    await waitFor(() => expect(acao).toHaveBeenCalledTimes(1));
    const f = acao.mock.calls[0][0] as FormData;
    expect(f.get("nome")).toBe("Pacote 10");
    expect(f.get("sessoes_total")).toBe("10");
    expect(f.get("valor")).toBe("100");
    expect(f.get("parcelas")).toBe("3");
    expect(await screen.findByText("Informe o nome do pacote.")).toBeInTheDocument();
  });

  it("à vista não mostra divisão; pagar a primeira revela a forma", async () => {
    const usuario = userEvent.setup();
    render(<FormPacote hoje="2026-12-15" acao={vi.fn()} />);
    await usuario.type(screen.getByLabelText("Valor total"), "800");
    expect(screen.queryByText(/1ª de/)).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Forma de pagamento")).not.toBeInTheDocument();
    await usuario.click(screen.getByLabelText("A primeira parcela já foi paga"));
    expect(screen.getByLabelText("Forma de pagamento")).toBeInTheDocument();
  });
});
