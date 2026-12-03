import "fake-indexeddb/auto";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { clear, createStore } from "idb-keyval";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { compilarBase } from "@/conteudo/compilar";
import type { PacoteConteudo } from "@/conteudo/schema";
import { obterLocal, salvarLocal } from "@/lib/casos/fila-offline";
import type { CasoLocal } from "@/lib/casos/tipos";
import type { EstadoAvaliacao } from "@/motor/avaliacao";
import { EscolherAvaliacao } from "@/app/(app)/avaliar/EscolherAvaliacao";
import { NovaAvaliacao } from "@/app/(app)/avaliar/nova/NovaAvaliacao";
import { TelaAvaliacao } from "@/app/(app)/avaliar/caso/TelaAvaliacao";

// Fixture ampliada só neste teste: Berg com 3 itens e uma etapa com escala protegida.
const pacote: PacoteConteudo = structuredClone(compilarBase("tests/fixtures/conteudo"));
pacote.escalas.berg.itens!.push({
  id: "transferencias",
  texto: "Transferências",
  opcoes: [
    { valor: 0, rotulo: "Precisa de duas pessoas" },
    { valor: 2, rotulo: "Precisa de uma pessoa" },
    { valor: 4, rotulo: "Transfere com segurança" },
  ],
});
pacote.escalas.berg.faixas = [
  { min: 0, max: 5, nivel: "alto", interpretacao: "Alto risco de queda" },
  { min: 6, max: 9, nivel: "moderado", interpretacao: "Risco moderado de queda" },
  { min: 10, max: 12, nivel: "baixo", interpretacao: "Baixo risco de queda" },
];
const avc = pacote.diagnosticos.avc_subagudo;
avc.seguranca = ["PA > 180/110 mmHg", "SpO₂ < 90%"];
avc.etapas.push({ id: "incapacidade", titulo: "Incapacidade", tipo: "escala", escala: "oswestry" });

const replace = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace, back: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => "/avaliar",
}));
vi.mock("@/conteudo/carregar", () => ({
  usePacoteConteudo: () => ({ pacote, carregando: false }),
}));
// Estudante: só a área neurológica liberada; nada revisado; sem vídeos.
vi.mock("@/lib/supabase/navegador", () => ({
  criarClienteNavegador: () => ({
    auth: { getUser: async () => ({ data: { user: { id: "u1" } } }) },
    from: (tabela: string) => ({
      select: () => ({
        then: (ok: (r: unknown) => unknown) =>
          Promise.resolve({
            data: tabela === "liberacoes" ? [{ item: "area:neurologica", liberado: true }] : [],
            error: null,
          }).then(ok),
        eq: () => ({ maybeSingle: async () => ({ data: { papel: "estudante" }, error: null }) }),
      }),
    }),
  }),
}));

const ID = "33333333-3333-4333-8333-333333333333";

function caso(estado: Partial<EstadoAvaliacao> = {}, extra: Partial<CasoLocal> = {}): CasoLocal {
  return {
    id: ID,
    tipo: "avaliacao",
    sexo: "F",
    idade: 67,
    queixa: "",
    regiaoId: null,
    lado: null,
    diagnosticoId: "avc_subagudo",
    estado: { diagnosticoId: "avc_subagudo", etapas: {}, concluido: false, ...estado },
    resultado: null,
    versaoConteudo: pacote.versao,
    status: "em_investigacao",
    principalId: "avc_subagudo",
    hipoteseFinal: null,
    redFlag: false,
    anotacoes: "",
    revisao: 0,
    atualizadoEm: "2026-11-01T00:00:00.000Z",
    ...extra,
  };
}

const estadoLocal = async () => (await obterLocal(ID))!.estado as EstadoAvaliacao;

beforeEach(async () => {
  await clear(createStore("meufisio-casos", "casos"));
  replace.mockClear();
  vi.stubGlobal("fetch", vi.fn(() => Promise.reject(new TypeError("offline"))));
});

describe("/avaliar — área e diagnóstico", () => {
  it("área não liberada mostra 'em breve'; liberada não", async () => {
    render(<EscolherAvaliacao />);
    const orto = await screen.findByRole("button", { name: /Ortopedia/ });
    await waitFor(() => expect(within(orto).getByText("em breve")).toBeInTheDocument());
    const neuro = screen.getByRole("button", { name: /Neurológica/ });
    expect(within(neuro).queryByText("em breve")).not.toBeInTheDocument();
  });

  it('buscar "AVC" lista "AVC — fase subaguda" com link para iniciar', async () => {
    render(<EscolherAvaliacao />);
    await userEvent.type(screen.getByRole("searchbox", { name: "Buscar diagnóstico" }), "avc");
    const link = await screen.findByRole("link", { name: /AVC — fase subaguda/ });
    expect(link).toHaveAttribute("href", "/avaliar/nova?diagnostico=avc_subagudo");
  });

  it("escolher a área lista seus diagnósticos", async () => {
    render(<EscolherAvaliacao />);
    await waitFor(() => expect(within(screen.getByRole("button", { name: /Ortopedia/ })).getByText("em breve")).toBeInTheDocument());
    await userEvent.click(screen.getByRole("button", { name: /Neurológica/ }));
    expect(await screen.findByRole("link", { name: /AVC — fase subaguda/ })).toBeInTheDocument();
  });
});

describe("/avaliar/nova?diagnostico=", () => {
  it("cria o caso de avaliação e redireciona", async () => {
    render(<NovaAvaliacao diagnosticoId="avc_subagudo" texto="pós AVC" />);
    await waitFor(() => expect(replace).toHaveBeenCalledTimes(1));
    const destino = String(replace.mock.calls[0][0]);
    expect(destino).toMatch(/^\/avaliar\/caso\?id=[0-9a-f-]{36}$/);
    const c = (await obterLocal(new URL(destino, "http://x").searchParams.get("id")!))!;
    expect(c).toMatchObject({ tipo: "avaliacao", diagnosticoId: "avc_subagudo", queixa: "pós AVC", revisao: 1 });
    expect(c.estado).toEqual({ diagnosticoId: "avc_subagudo", etapas: {}, concluido: false });
  });

  it("diagnóstico inexistente não cria caso", async () => {
    render(<NovaAvaliacao diagnosticoId="nao_existe" texto="" />);
    expect(await screen.findByText("Diagnóstico não encontrado.")).toBeInTheDocument();
    expect(replace).not.toHaveBeenCalled();
  });
});

describe("Tela da avaliação", () => {
  it("subtítulo com diagnóstico, sexo e idade; barra de segurança com os itens", async () => {
    await salvarLocal(caso());
    render(<TelaAvaliacao casoId={ID} />);
    expect(await screen.findByText("AVC — fase subaguda · F, 67a")).toBeInTheDocument();
    const barra = screen.getByRole("note", { name: "Segurança" });
    expect(within(barra).getByText("Interrompa e avise o preceptor se:")).toBeInTheDocument();
    expect(within(barra).getByText("PA > 180/110 mmHg")).toBeInTheDocument();
    expect(within(barra).getByText("SpO₂ < 90%")).toBeInTheDocument();
  });

  it("checklist: marcar um item conclui a etapa e o roteiro avança", async () => {
    await salvarLocal(caso());
    render(<TelaAvaliacao casoId={ID} />);
    await userEvent.click(await screen.findByRole("checkbox", { name: "PA" }));
    await waitFor(async () => expect((await estadoLocal()).etapas.sinais_vitais?.checklist).toEqual({ PA: true }));
    const roteiro = screen.getByRole("list", { name: "Roteiro" });
    expect(within(roteiro).getByRole("button", { name: /Sinais vitais.*feita/ })).toBeInTheDocument();
  });

  it("escala: 2 de 3 itens mostra Parcial; o 3º mostra a faixa", async () => {
    await salvarLocal(caso());
    render(<TelaAvaliacao casoId={ID} />);
    await userEvent.click(await screen.findByRole("button", { name: /Equilíbrio/ }));
    expect(screen.getByText("Item 1 de 3")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "4: Independente" }));
    expect(await screen.findByText("Item 2 de 3")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "4: Seguro" }));
    const total = screen.getByRole("status", { name: "Total da escala" });
    await waitFor(() => expect(within(total).getByText("Parcial")).toBeInTheDocument());
    expect(total).toHaveTextContent("8/12");
    expect(within(total).queryByText(/risco de queda/i)).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "2: Precisa de uma pessoa" }));
    await waitFor(() => expect(total).toHaveTextContent("10/12"));
    expect(within(total).getByText("Baixo risco de queda")).toBeInTheDocument();
    expect(within(total).queryByText("Parcial")).not.toBeInTheDocument();
    await waitFor(async () =>
      expect((await estadoLocal()).etapas.equilibrio?.escala).toEqual({
        sentado_para_em_pe: 4,
        em_pe_sem_apoio: 4,
        transferencias: 2,
      }),
    );
  });

  it("escala protegida não mostra itens; mostra a referência e o campo de total", async () => {
    await salvarLocal(caso());
    render(<TelaAvaliacao casoId={ID} />);
    await userEvent.click(await screen.findByRole("button", { name: /Incapacidade/ }));
    expect(
      screen.getByText("Escala protegida por direitos autorais — consulte: Fairbank JC et al., 1980"),
    ).toBeInTheDocument();
    expect(screen.queryByText(/^Item \d+ de/)).not.toBeInTheDocument();
    await userEvent.type(screen.getByLabelText("Total obtido"), "34");
    await waitFor(async () => expect((await estadoLocal()).etapas.incapacidade?.medida).toBe(34));
    expect(screen.queryByText("Incapacidade moderada")).not.toBeInTheDocument();
  });

  it("medida: digitar o valor grava a etapa", async () => {
    await salvarLocal(caso());
    render(<TelaAvaliacao casoId={ID} />);
    await userEvent.click(await screen.findByRole("button", { name: /Marcha/ }));
    await userEvent.type(screen.getByLabelText("Velocidade em 10 m (m/s)"), "0.8");
    await waitFor(async () => expect((await estadoLocal()).etapas.marcha?.medida).toBe(0.8));
  });

  it("concluir mostra objetivos e conduta com link PubMed; observação com aviso de privacidade", async () => {
    await salvarLocal(caso({ etapas: { equilibrio: { escala: { sentado_para_em_pe: 4, em_pe_sem_apoio: 2, transferencias: 0 } } } }));
    render(<TelaAvaliacao casoId={ID} />);
    await userEvent.click(await screen.findByRole("button", { name: "Concluir avaliação" }));
    expect(await screen.findByText("Marcha com supervisão")).toBeInTheDocument();
    expect(screen.getByText("Treino de marcha orientado a tarefa.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Gait training after stroke/ })).toHaveAttribute(
      "href",
      "https://pubmed.ncbi.nlm.nih.gov/22222222/",
    );
    expect(screen.getByText(/6\/12/)).toBeInTheDocument();
    expect(screen.getByText(/Risco moderado de queda/)).toBeInTheDocument();
    expect(screen.getByLabelText("Observações")).toBeInTheDocument();
    expect(screen.getByText(/não escreva o nome/i)).toBeInTheDocument();
    await waitFor(async () => expect((await estadoLocal()).concluido).toBe(true));
    await userEvent.type(screen.getByLabelText("Observações"), "Boa evolução");
    await waitFor(async () => expect((await obterLocal(ID))!.anotacoes).toBe("Boa evolução"));
  });

  it("caso inexistente mostra mensagem", async () => {
    render(<TelaAvaliacao casoId={ID} />);
    expect(await screen.findByText("Caso não encontrado.")).toBeInTheDocument();
  });
});
