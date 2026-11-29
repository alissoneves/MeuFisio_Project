import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { PacoteConteudo, Regiao } from "@/conteudo/schema";
import { Inicio } from "@/app/(app)/Inicio";

const push = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push, replace: vi.fn(), back: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => "/",
}));

const regiao = (id: string, nome: string, palavras: string[] = []): Regiao => ({
  id,
  nome,
  lados: true,
  palavras_chave: palavras,
  perguntas: [],
  condicoes: [],
});

const pacote = {
  versao: "t1",
  artigos: {},
  testes: {},
  escalas: {},
  glossario: [],
  hashes: {},
  regioes: {
    ombro: regiao("ombro", "Ombro", ["manguito"]),
    toracica: regiao("toracica", "Coluna torácica"),
    lombar: regiao("lombar", "Coluna lombar", ["lombalgia"]),
  },
  diagnosticos: {
    avc_subagudo: {
      id: "avc_subagudo",
      area: "neurologica",
      nome: "AVC — fase subaguda",
      sinonimos: ["AVC"],
      seguranca: [],
      etapas: [],
      objetivos: [],
      conduta: [],
    },
  },
} as unknown as PacoteConteudo;

const AGORA = new Date("2026-11-18T12:00:00Z");
const DIA = 86_400_000;

function responder(dados: unknown) {
  return Promise.resolve(new Response(JSON.stringify(dados), { headers: { "content-type": "application/json" } }));
}

const fetchFalso = vi.fn((url: string) => {
  if (url.startsWith("/conteudo/atual.json")) return responder({ versao: "t1" });
  if (url.startsWith("/conteudo/t1.json")) return responder(pacote);
  if (url.startsWith("/api/casos/parecidos")) {
    return responder({
      casos: [
        {
          id: "11111111-1111-4111-8111-111111111111",
          numero: 12,
          queixa: "dor no ombro direito ao levantar o braço",
          hipotese_final: "Tendinopatia do bíceps",
          status: "confirmado",
          regiao_id: "ombro",
          lado: "direito",
          criado_em: new Date(AGORA.getTime() - 12 * DIA).toISOString(),
          pontuacao: 0.9,
        },
      ],
    });
  }
  return Promise.reject(new Error(`URL inesperada: ${url}`));
});

const chamadasParecidos = () =>
  fetchFalso.mock.calls.filter(([u]) => String(u).startsWith("/api/casos/parecidos"));

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true, toFake: ["setTimeout", "clearTimeout", "Date"] });
  vi.setSystemTime(AGORA);
  vi.stubGlobal("fetch", fetchFalso);
  push.mockClear();
  fetchFalso.mockClear();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

async function montar() {
  const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
  render(<Inicio nome="Ana" />);
  const botao = screen.getByRole("button", { name: "Buscar" });
  await waitFor(() => expect(botao).toBeEnabled());
  const campo = screen.getByRole("searchbox", { name: /queixa ou diagnóstico/i });
  return { user, campo, botao };
}

describe("Página inicial", () => {
  it("saúda, mostra os dois caminhos, atalhos, aviso de privacidade e nav com Início ativo", async () => {
    await montar();
    expect(screen.getByText("Olá, Ana")).toBeInTheDocument();
    expect(screen.getByText("Qual é o caso de hoje?")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Investigar caso/ })).toHaveAttribute("href", "/investigar/novo");
    expect(screen.getByRole("link", { name: /Avaliar paciente/ })).toHaveAttribute("href", "/avaliar");
    expect(screen.getByRole("link", { name: /Glossário/ })).toHaveAttribute("href", "/glossario");
    expect(screen.getByRole("link", { name: /Meus casos/ })).toHaveAttribute("href", "/casos");
    expect(screen.getByRole("link", { name: "Abrir mapa do corpo" })).toHaveAttribute("href", "/investigar/novo");
    expect(screen.getByText(/não escreva o nome/i)).toBeInTheDocument();
    const nav = screen.getByRole("navigation", { name: "Navegação principal" });
    expect(nav).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Início" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "Buscar" })).not.toHaveAttribute("aria-current");
  });

  it('"dor nas costas" + enviar mostra as opções Coluna torácica e Coluna lombar', async () => {
    const { user, campo } = await montar();
    await user.type(campo, "dor nas costas{Enter}");
    const toracica = await screen.findByRole("button", { name: "Coluna torácica" });
    expect(screen.getByRole("button", { name: "Coluna lombar" })).toBeInTheDocument();
    expect(push).not.toHaveBeenCalled();
    await user.click(toracica);
    expect(push).toHaveBeenCalledWith("/investigar/novo?texto=dor+nas+costas&regiao=toracica");
  });

  it('"pós AVC" navega para a nova avaliação de avc_subagudo com o texto', async () => {
    const { user, campo, botao } = await montar();
    await user.type(campo, "pós AVC");
    await user.click(botao);
    expect(push).toHaveBeenCalledWith("/avaliar/nova?diagnostico=avc_subagudo&texto=p%C3%B3s+AVC");
  });

  it("queixa com região e lado vai direto para investigar", async () => {
    const { user, campo } = await montar();
    await user.type(campo, "dor no ombro direito{Enter}");
    expect(push).toHaveBeenCalledWith("/investigar/novo?texto=dor+no+ombro+direito&regiao=ombro&lado=direito");
  });

  it("texto sem região nem diagnóstico pede para tocar no corpo ou escolher a área", async () => {
    const { user, campo } = await montar();
    await user.type(campo, "paciente cansado{Enter}");
    expect(await screen.findByText("Não reconheci a região. Toque no corpo ou escolha a área.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Tocar no corpo" })).toHaveAttribute(
      "href",
      "/investigar/novo?texto=paciente+cansado",
    );
    expect(screen.getByRole("link", { name: "Escolher a área" })).toHaveAttribute("href", "/avaliar");
    expect(push).not.toHaveBeenCalled();
  });

  it("enquanto digita, após 400 ms consulta parecidos uma vez e mostra o aviso", async () => {
    const { user, campo } = await montar();
    await user.type(campo, "dor no ombro direito");
    expect(chamadasParecidos()).toHaveLength(0);
    await act(() => vi.advanceTimersByTimeAsync(400));
    await waitFor(() => expect(chamadasParecidos()).toHaveLength(1));
    const url = new URL(String(chamadasParecidos()[0][0]), "http://x");
    expect(url.searchParams.get("texto")).toBe("dor no ombro direito");
    expect(url.searchParams.get("regiao")).toBe("ombro");
    expect(await screen.findByText("Você teve um caso parecido há 12 dias")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Ver caso #12/ })).toHaveAttribute(
      "href",
      "/casos/11111111-1111-4111-8111-111111111111",
    );
    expect(screen.getByRole("link", { name: "Comparar" })).toHaveAttribute(
      "href",
      "/casos/comparar?a=11111111-1111-4111-8111-111111111111&texto=dor+no+ombro+direito",
    );
    await user.click(screen.getByRole("button", { name: "Novo caso" }));
    expect(push).toHaveBeenCalledWith("/investigar/novo?texto=dor+no+ombro+direito&regiao=ombro&lado=direito");
    expect(chamadasParecidos()).toHaveLength(1);
  });

  it("sem região reconhecida não consulta parecidos", async () => {
    const { user, campo } = await montar();
    await user.type(campo, "paciente cansado");
    await act(() => vi.advanceTimersByTimeAsync(400));
    expect(chamadasParecidos()).toHaveLength(0);
  });
});
