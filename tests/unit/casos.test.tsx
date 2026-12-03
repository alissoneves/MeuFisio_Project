import "fake-indexeddb/auto";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { clear, createStore } from "idb-keyval";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { compilarBase } from "@/conteudo/compilar";
import { guardarDoServidor, obterRegistroLocal, salvarLocal } from "@/lib/casos/fila-offline";
import { lerCaso } from "@/lib/casos/abrir";
import type { CasoLocal, CasoSalvo } from "@/lib/casos/tipos";
import { ListaCasos } from "@/components/ListaCasos";
import { DetalheCaso } from "@/app/(app)/casos/[casoId]/DetalheCaso";

const pacote = compilarBase("tests/fixtures/conteudo");

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn(), prefetch: vi.fn(), refresh: vi.fn() }),
  usePathname: () => "/casos",
}));
vi.mock("@/conteudo/carregar", () => ({ usePacoteConteudo: () => ({ pacote, carregando: false }) }));
vi.mock("@/lib/supabase/navegador", () => ({
  criarClienteNavegador: () => ({
    auth: { getUser: async () => ({ data: { user: { id: "u1" } } }) },
    from: () => ({
      select: () => ({
        then: (ok: (r: unknown) => unknown) => Promise.resolve({ data: [], error: null }).then(ok),
        eq: () => ({ maybeSingle: async () => ({ data: { papel: "estudante" }, error: null }) }),
      }),
    }),
  }),
}));
const acoes = vi.hoisted(() => ({
  salvarAnotacoes: vi.fn(),
  alterarStatus: vi.fn(),
  definirHipoteseFinal: vi.fn(),
}));
vi.mock("@/app/(app)/casos/acoes", () => acoes);

const AGORA = new Date("2026-11-18T12:00:00Z");
const DIA = 86_400_000;

function salvo(n: number, extra: Partial<CasoSalvo> = {}): CasoSalvo {
  return {
    id: `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`,
    tipo: "investigacao",
    sexo: "M",
    idade: 34,
    queixa: "dor no ombro direito ao levantar o braço",
    regiaoId: "ombro",
    lado: "direito",
    diagnosticoId: null,
    estado: {
      regiaoId: "ombro",
      lado: "direito",
      respostas: { local_dor: "anterior" },
      testes: { speed: "positivo", yergason: "negativo" },
      alertasVistos: [],
      encerrado: true,
    },
    resultado: null,
    versaoConteudo: pacote.versao,
    status: "confirmado",
    principalId: "tendinopatia_biceps",
    hipoteseFinal: "Tendinopatia do bíceps",
    redFlag: false,
    anotacoes: "",
    revisao: 2,
    atualizadoEm: new Date(AGORA.getTime() - 12 * DIA).toISOString(),
    numero: n,
    criadoEm: new Date(AGORA.getTime() - 12 * DIA).toISOString(),
    ...extra,
  };
}

const avaliacao = salvo(13, {
  tipo: "avaliacao",
  sexo: "F",
  idade: 67,
  queixa: "",
  regiaoId: null,
  lado: null,
  diagnosticoId: "avc_subagudo",
  estado: { diagnosticoId: "avc_subagudo", etapas: {}, concluido: false },
  status: "em_investigacao",
  principalId: "avc_subagudo",
  hipoteseFinal: null,
});

beforeEach(async () => {
  await clear(createStore("meufisio-casos", "casos"));
  Object.values(acoes).forEach((f) => f.mockReset());
  vi.stubGlobal("fetch", vi.fn(() => Promise.reject(new TypeError("offline"))));
});
afterEach(() => {
  vi.useRealTimers();
});

describe("Lista de casos", () => {
  it("mostra título, meta só com sexo/idade e etiquetas", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true, toFake: ["Date"] });
    vi.setSystemTime(AGORA);
    render(<ListaCasos casos={[salvo(12), avaliacao]} />);
    const cartao = await screen.findByRole("link", { name: /Tendinopatia do bíceps/ });
    const meta = within(cartao).getByText(/^Caso #12/);
    expect(meta.textContent).toBe("Caso #12 · M, 34a · Ombro D · há 12 dias");
    expect(within(cartao).getByText("Confirmado")).toBeInTheDocument();
    const aval = screen.getByRole("link", { name: /AVC — fase subaguda/ });
    expect(within(aval).getByText(/^Caso #13/).textContent).toBe("Caso #13 · F, 67a · Neurológica · há 12 dias");
    expect(within(aval).getByText("Em investigação")).toBeInTheDocument();
  });

  it('filtro "Avaliação" esconde investigações; "Todos · N" conta tudo', async () => {
    render(<ListaCasos casos={[salvo(12), avaliacao]} />);
    expect(await screen.findByRole("button", { name: "Todos · 2" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Avaliação" }));
    expect(screen.queryByRole("link", { name: /Tendinopatia do bíceps/ })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: /AVC — fase subaguda/ })).toBeInTheDocument();
  });

  it("filtro por região/área mostra só as presentes", async () => {
    render(<ListaCasos casos={[salvo(12), avaliacao]} />);
    const filtros = await screen.findByRole("group", { name: "Região ou área" });
    expect(within(filtros).getByRole("button", { name: "Ombro" })).toBeInTheDocument();
    expect(within(filtros).getByRole("button", { name: "Neurológica" })).toBeInTheDocument();
    expect(within(filtros).queryByRole("button", { name: "Joelho" })).not.toBeInTheDocument();
    await userEvent.click(within(filtros).getByRole("button", { name: "Ombro" }));
    expect(screen.queryByRole("link", { name: /AVC/ })).not.toBeInTheDocument();
  });

  it('caso com redFlag mostra "Encaminhado"', async () => {
    render(<ListaCasos casos={[salvo(12, { redFlag: true })]} />);
    const cartao = await screen.findByRole("link", { name: /Tendinopatia do bíceps/ });
    expect(within(cartao).getByText("Encaminhado")).toBeInTheDocument();
  });

  it("busca filtra por queixa, hipótese ou teste", async () => {
    render(<ListaCasos casos={[salvo(12), avaliacao]} />);
    const busca = await screen.findByRole("searchbox", { name: "Buscar em meus casos" });
    await userEvent.type(busca, "speed");
    expect(screen.getByRole("link", { name: /Tendinopatia do bíceps/ })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /AVC/ })).not.toBeInTheDocument();
  });

  it('caso pendente no aparelho aparece com "não sincronizado"', async () => {
    const local: CasoLocal = { ...salvo(99), id: "99999999-9999-4999-8999-999999999999", hipoteseFinal: "Caso offline" };
    await salvarLocal(local);
    render(<ListaCasos casos={[salvo(12)]} />);
    const cartao = await screen.findByRole("link", { name: /Caso offline/ });
    expect(within(cartao).getByText("não sincronizado")).toBeInTheDocument();
    expect(cartao).toHaveAttribute("href", `/investigar/caso?id=${local.id}`);
  });
});

describe("Detalhe do caso", () => {
  it("anotações: autosave 800 ms chama salvarAnotacoes uma vez", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true, toFake: ["setTimeout", "clearTimeout"] });
    acoes.salvarAnotacoes.mockResolvedValue({ ok: true, caso: salvo(12, { anotacoes: "reavaliar", revisao: 3 }) });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    render(<DetalheCaso caso={salvo(12)} outros={[]} />);
    await user.type(await screen.findByLabelText("Anotações"), "reavaliar");
    expect(acoes.salvarAnotacoes).not.toHaveBeenCalled();
    await act(() => vi.advanceTimersByTimeAsync(800));
    await waitFor(() => expect(acoes.salvarAnotacoes).toHaveBeenCalledTimes(1));
    expect(acoes.salvarAnotacoes).toHaveBeenCalledWith(salvo(12).id, "reavaliar");
    expect(screen.getByText(/não escreva o nome/i)).toBeInTheDocument();
    await waitFor(async () => expect((await obterRegistroLocal(salvo(12).id))?.caso.revisao).toBe(3));
  });

  it("mostra ficha sem nome, testes com resultado e Continuar no caminho certo", async () => {
    render(<DetalheCaso caso={salvo(12)} outros={[]} />);
    expect(await screen.findByText("M, 34a · Ombro D")).toBeInTheDocument();
    const testes = screen.getByRole("list", { name: "Testes realizados" });
    expect(within(testes).getByText("Teste de Speed")).toBeInTheDocument();
    expect(within(testes).getByText("Positivo")).toHaveClass("pos");
    expect(within(testes).getByText("Negativo")).toHaveClass("neg");
    expect(screen.getByRole("link", { name: "Continuar" })).toHaveAttribute("href", `/investigar/caso?id=${salvo(12).id}`);
  });

  it("status alternável chama alterarStatus", async () => {
    acoes.alterarStatus.mockResolvedValue({ ok: true, caso: salvo(12, { status: "em_investigacao", revisao: 3 }) });
    render(<DetalheCaso caso={salvo(12)} outros={[]} />);
    await userEvent.click(await screen.findByRole("button", { name: "Marcar como em investigação" }));
    expect(acoes.alterarStatus).toHaveBeenCalledWith(salvo(12).id, "em_investigacao");
    expect(await screen.findByText("Em investigação")).toBeInTheDocument();
  });

  it("hipótese final editável chama definirHipoteseFinal", async () => {
    acoes.definirHipoteseFinal.mockResolvedValue({ ok: true, caso: salvo(12, { hipoteseFinal: "SLAP", revisao: 3 }) });
    render(<DetalheCaso caso={salvo(12)} outros={[]} />);
    const campo = await screen.findByLabelText("Hipótese final");
    await userEvent.clear(campo);
    await userEvent.type(campo, "SLAP");
    await userEvent.click(screen.getByRole("button", { name: "Salvar hipótese" }));
    expect(acoes.definirHipoteseFinal).toHaveBeenCalledWith(salvo(12).id, "SLAP");
  });
});

describe("lerCaso", () => {
  const id = salvo(12).id;
  it("cópia local não pendente: prefere a versão do servidor", async () => {
    await guardarDoServidor(salvo(12, { revisao: 2, anotacoes: "velha" }));
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify({ caso: salvo(12, { revisao: 5, anotacoes: "nova" }) }))),
    );
    expect(await lerCaso(id)).toMatchObject({ revisao: 5, anotacoes: "nova" });
  });

  it("offline: usa a cópia local", async () => {
    await guardarDoServidor(salvo(12, { revisao: 2, anotacoes: "velha" }));
    expect(await lerCaso(id)).toMatchObject({ anotacoes: "velha" });
  });

  it("cópia pendente: usa a local sem consultar o servidor", async () => {
    await salvarLocal(salvo(12, { anotacoes: "editada offline" }));
    const f = vi.fn();
    vi.stubGlobal("fetch", f);
    expect(await lerCaso(id)).toMatchObject({ anotacoes: "editada offline" });
    expect(f).not.toHaveBeenCalled();
  });
});
