import "fake-indexeddb/auto";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { clear, createStore } from "idb-keyval";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { compilarBase } from "@/conteudo/compilar";
import type { CasoLocal } from "@/lib/casos/tipos";
import { listarPendentes, obterLocal, salvarLocal, sincronizarAgora } from "@/lib/casos/fila-offline";
import type { EstadoInvestigacao } from "@/motor/investigacao";
import { TelaInvestigacao } from "@/app/(app)/investigar/caso/TelaInvestigacao";
import { NovaInvestigacao } from "@/app/(app)/investigar/novo/NovaInvestigacao";

const pacote = compilarBase("tests/fixtures/conteudo");

const replace = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace, back: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => "/investigar/caso",
}));
vi.mock("@/conteudo/carregar", () => ({
  usePacoteConteudo: () => ({ pacote, carregando: false }),
}));
// Supabase (liberações, revisões, vídeos): estudante, tudo liberado, nada revisado, sem vídeos.
vi.mock("@/lib/supabase/navegador", () => ({
  criarClienteNavegador: () => ({
    auth: { getUser: async () => ({ data: { user: { id: "u1" } } }) },
    from: (tabela: string) => ({
      select: () => ({
        then: (ok: (r: unknown) => unknown) =>
          Promise.resolve({
            data: tabela === "liberacoes" ? [{ item: "regiao:ombro", liberado: true }] : [],
            error: null,
          }).then(ok),
        eq: () => ({ maybeSingle: async () => ({ data: { papel: "estudante" }, error: null }) }),
      }),
    }),
  }),
}));

const ID = "22222222-2222-4222-8222-222222222222";

function caso(estado: Partial<EstadoInvestigacao> = {}, extra: Partial<CasoLocal> = {}): CasoLocal {
  return {
    id: ID,
    tipo: "investigacao",
    sexo: "F",
    idade: 30,
    queixa: "dor no ombro direito",
    regiaoId: "ombro",
    lado: "direito",
    diagnosticoId: null,
    estado: {
      regiaoId: "ombro",
      lado: "direito",
      respostas: {},
      testes: {},
      alertasVistos: [],
      encerrado: false,
      ...estado,
    },
    resultado: null,
    versaoConteudo: pacote.versao,
    status: "em_investigacao",
    principalId: null,
    hipoteseFinal: null,
    redFlag: false,
    anotacoes: "",
    revisao: 0,
    atualizadoEm: "2026-11-01T00:00:00.000Z",
    ...extra,
  };
}

beforeEach(async () => {
  await clear(createStore("meufisio-casos", "casos"));
  replace.mockClear();
  // Sem rede: a sincronização falha e os casos ficam pendentes no aparelho.
  vi.stubGlobal("fetch", vi.fn(() => Promise.reject(new TypeError("offline"))));
});

const estadoLocal = async () => (await obterLocal(ID))!.estado as EstadoInvestigacao;

describe("Tela Investigar caso", () => {
  it("sem sexo e idade mostra a ficha antes da primeira pergunta; Pular segue", async () => {
    await salvarLocal(caso({}, { sexo: null, idade: null }));
    render(<TelaInvestigacao casoId={ID} />);
    expect(await screen.findByRole("group", { name: "Sexo" })).toBeInTheDocument();
    expect(screen.queryByText("Onde a dor é mais forte?")).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Pular" }));
    expect(await screen.findByText("Onde a dor é mais forte?")).toBeInTheDocument();
  });

  it("ficha preenchida grava sexo e idade", async () => {
    await salvarLocal(caso({}, { sexo: null, idade: null }));
    render(<TelaInvestigacao casoId={ID} />);
    await userEvent.click(await screen.findByRole("button", { name: "Feminino" }));
    await userEvent.type(screen.getByLabelText("Idade"), "42");
    await userEvent.click(screen.getByRole("button", { name: "Continuar" }));
    expect(await screen.findByText("Onde a dor é mais forte?")).toBeInTheDocument();
    const salvo = await obterLocal(ID);
    expect(salvo).toMatchObject({ sexo: "F", idade: 42 });
  });

  it("conflito com outro aparelho: avisa, recarrega a versão vencedora e o próximo toque parte dela", async () => {
    await salvarLocal(caso());
    render(<TelaInvestigacao casoId={ID} />);
    await screen.findByText("Onde a dor é mais forte?");
    const vencedora = caso({ respostas: { local_dor: "anterior" } }, { revisao: 9, anotacoes: "do outro aparelho" });
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ atual: vencedora }), { status: 409 })));
    await sincronizarAgora();
    expect(await screen.findByText(/alterado em outro aparelho/)).toBeInTheDocument();
    expect(await screen.findByText("A dor piora à noite?")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Sim" }));
    await waitFor(async () => expect(await obterLocal(ID)).toMatchObject({ revisao: 10, anotacoes: "do outro aparelho" }));
  });

  it("responder uma opção grava localmente e avança", async () => {
    await salvarLocal(caso());
    render(<TelaInvestigacao casoId={ID} />);
    // Carregar do IndexedDB (fake) pode passar de 1 s com a suíte toda em paralelo.
    await userEvent.click(await screen.findByRole("button", { name: "Na frente" }, { timeout: 5000 }));
    expect(await screen.findByText("A dor piora à noite?", {}, { timeout: 5000 })).toBeInTheDocument();
    await waitFor(async () => expect((await estadoLocal()).respostas).toEqual({ local_dor: "anterior" }), { timeout: 5000 });
    expect(await listarPendentes()).toHaveLength(1);
  });

  it("opção com red flag abre o alerta; Entendi segue; resultado encaminha sem conduta", async () => {
    await salvarLocal(caso());
    render(<TelaInvestigacao casoId={ID} />);
    await userEvent.click(await screen.findByRole("button", { name: "Após queda, com deformidade" }));
    const alerta = await screen.findByRole("alertdialog");
    expect(within(alerta).getByText("Possível fratura ou luxação")).toBeInTheDocument();
    expect(within(alerta).getByText("Encaminhar para avaliação médica")).toBeInTheDocument();
    await userEvent.click(within(alerta).getByRole("button", { name: "Entendi" }));
    expect(await screen.findByText("A dor desce pelo braço?")).toBeInTheDocument();
    await waitFor(async () => expect((await estadoLocal()).alertasVistos).toEqual(["local_dor.trauma_deformidade"]));

    await userEvent.click(screen.getByRole("button", { name: "Ver resultado agora" }));
    expect(await screen.findByText("Encaminhar / discutir com o preceptor")).toBeInTheDocument();
    expect(screen.queryByText("Exercício excêntrico progressivo.")).not.toBeInTheDocument();
    expect(screen.queryByText("Estabilização escapular.")).not.toBeInTheDocument();
    await waitFor(async () => expect((await obterLocal(ID))!.redFlag).toBe(true));
  });

  it("resultado normal mostra conduta com artigo e link PubMed, e a frase obrigatória", async () => {
    await salvarLocal(caso({ respostas: { local_dor: "anterior" }, testes: { speed: "positivo" }, encerrado: true }));
    render(<TelaInvestigacao casoId={ID} />);
    expect(await screen.findByText("Exercício excêntrico progressivo.")).toBeInTheDocument();
    const link = screen.getByRole("link", { name: /Eccentric exercise for biceps tendinopathy/ });
    expect(link).toHaveAttribute("href", "https://pubmed.ncbi.nlm.nih.gov/11111111/");
    expect(
      screen.getAllByText("Hipóteses para você confirmar com testes e com seu preceptor — não é um diagnóstico.").length,
    ).toBeGreaterThan(0);
    await waitFor(async () =>
      expect(await obterLocal(ID)).toMatchObject({
        principalId: "tendinopatia_biceps",
        hipoteseFinal: "Tendinopatia da cabeça longa do bíceps",
        redFlag: false,
      }),
    );
  });

  it("todas as respostas 'Não sei' → faltam dados", async () => {
    await salvarLocal(caso({ respostas: { local_dor: "nao_sei", irradia: "nao_sei" }, encerrado: true }));
    render(<TelaInvestigacao casoId={ID} />);
    expect(
      await screen.findByText(
        "Faltam dados para sugerir hipóteses — tente os testes da região ou converse com seu preceptor",
      ),
    ).toBeInTheDocument();
  });

  it("testes sugeridos: registrar Positivo grava e avança", async () => {
    await salvarLocal(caso({ respostas: { local_dor: "anterior", dor_noturna: "nao", irradia: "nao" } }));
    render(<TelaInvestigacao casoId={ID} />);
    const speed = await screen.findByRole("region", { name: "Teste de Speed" });
    expect(within(speed).getByText(/Flexão do ombro contra resistência/)).toBeInTheDocument();
    await userEvent.click(within(speed).getByRole("button", { name: "Positivo" }));
    await waitFor(async () => expect((await estadoLocal()).testes).toEqual({ speed: "positivo" }));
  });

  it("gaveta mostra 'Alta' e nunca '%'", async () => {
    await salvarLocal(caso());
    render(<TelaInvestigacao casoId={ID} />);
    await userEvent.click(await screen.findByRole("button", { name: "Na frente" }));
    const gaveta = await screen.findByRole("complementary", { name: "Hipóteses" });
    await waitFor(() => expect(within(gaveta).getByText("Alta")).toBeInTheDocument());
    expect(within(gaveta).getByText("Tendinopatia da cabeça longa do bíceps")).toBeInTheDocument();
    expect(document.body.textContent).not.toContain("%");
  });

  it("caso com versão antiga e resposta órfã mostra o aviso de atualização", async () => {
    await salvarLocal(
      caso({ respostas: { pergunta_removida: "x", local_dor: "anterior" } }, { versaoConteudo: "antiga" }),
    );
    render(<TelaInvestigacao casoId={ID} />);
    expect(await screen.findByText("O conteúdo foi atualizado desde a última vez.")).toBeInTheDocument();
    expect(await screen.findByText("A dor piora à noite?")).toBeInTheDocument();
    await waitFor(async () => {
      const c = (await obterLocal(ID))!;
      expect(c.versaoConteudo).toBe(pacote.versao);
      expect((c.estado as EstadoInvestigacao).respostas).toEqual({ local_dor: "anterior" });
    });
  });

  it("caso inexistente mostra mensagem", async () => {
    render(<TelaInvestigacao casoId={ID} />);
    expect(await screen.findByText("Caso não encontrado.")).toBeInTheDocument();
  });
});

describe("/investigar/novo", () => {
  it("com região cria o caso (com pré-respostas do texto) e redireciona", async () => {
    render(<NovaInvestigacao texto="dor na frente do ombro" regiao="ombro" lado="direito" />);
    await waitFor(() => expect(replace).toHaveBeenCalledTimes(1));
    const destino = String(replace.mock.calls[0][0]);
    expect(destino).toMatch(/^\/investigar\/caso\?id=[0-9a-f-]{36}$/);
    const c = (await obterLocal(new URL(destino, "http://x").searchParams.get("id")!))!;
    expect(c).toMatchObject({
      tipo: "investigacao",
      queixa: "dor na frente do ombro",
      regiaoId: "ombro",
      lado: "direito",
      versaoConteudo: pacote.versao,
      revisao: 1,
    });
    expect((c.estado as EstadoInvestigacao).respostas).toEqual({ local_dor: "anterior" });
  });

  it("sem região mostra o mapa; tocar numa região cria o caso", async () => {
    render(<NovaInvestigacao texto="" regiao={null} lado={null} />);
    expect(await screen.findByText("Onde dói?")).toBeInTheDocument();
    expect(replace).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: "Ombro esquerdo" }));
    await waitFor(() => expect(replace).toHaveBeenCalledTimes(1));
    const c = (await obterLocal(new URL(String(replace.mock.calls[0][0]), "http://x").searchParams.get("id")!))!;
    expect(c).toMatchObject({ regiaoId: "ombro", lado: "esquerdo" });
  });

  it("região que não existe no pacote mostra o mapa", async () => {
    render(<NovaInvestigacao texto="dor" regiao="joelho" lado={null} />);
    expect(await screen.findByText("Onde dói?")).toBeInTheDocument();
    expect(replace).not.toHaveBeenCalled();
  });
});
