import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buscarVideos } from "@/lib/youtube-servidor";

const fetchFalso = vi.fn();
const resposta = (corpo: unknown, status = 200) => new Response(JSON.stringify(corpo), { status });

beforeEach(() => {
  vi.stubGlobal("fetch", fetchFalso);
  vi.stubEnv("YOUTUBE_API_KEY", "CHAVE-SECRETA");
});
afterEach(() => {
  fetchFalso.mockReset();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

const BUSCA = { items: [{ id: { videoId: "abcdefghijk" }, snippet: { title: "Equilíbrio", channelTitle: "Canal", thumbnails: { medium: { url: "https://i.ytimg.com/x.jpg" } } } }] };
const DETALHES = { items: [{ id: "abcdefghijk", contentDetails: { duration: "PT6M12S" } }] };

describe("buscarVideos", () => {
  it("sem chave: avisa e não chama a API", async () => {
    vi.stubEnv("YOUTUBE_API_KEY", "");
    const r = await buscarVideos("termos", "");
    expect(r).toMatchObject({ ok: false, motivo: "sem_chave" });
    expect(fetchFalso).not.toHaveBeenCalled();
  });

  it("consulta inválida: recusa sem gastar cota", async () => {
    const r = await buscarVideos("termos", "x".repeat(200));
    expect(r).toMatchObject({ ok: false, motivo: "consulta_invalida", mensagem: "Digite uma busca de até 100 caracteres." });
    expect(fetchFalso).not.toHaveBeenCalled();
  });

  it("cota esgotada (403 quotaExceeded) devolve o aviso do dia", async () => {
    fetchFalso.mockResolvedValue(resposta({ error: { errors: [{ reason: "quotaExceeded" }] } }, 403));
    const r = await buscarVideos("termos", "");
    expect(r).toEqual({ ok: false, motivo: "cota", mensagem: "Limite diário do YouTube atingido. Volta amanhã." });
  });

  it("erro 500 e falha de rede viram 'falha', sem vazar a chave", async () => {
    fetchFalso.mockResolvedValueOnce(resposta({}, 500));
    const a = await buscarVideos("termos", "");
    fetchFalso.mockRejectedValueOnce(new Error("rede CHAVE-SECRETA"));
    const b = await buscarVideos("termos", "");
    for (const r of [a, b]) {
      expect(r).toMatchObject({ ok: false, motivo: "falha" });
      expect(JSON.stringify(r)).not.toContain("CHAVE-SECRETA");
    }
  });

  it("sucesso: busca vídeos incorporáveis em português e depois pega as durações", async () => {
    fetchFalso.mockResolvedValueOnce(resposta(BUSCA)).mockResolvedValueOnce(resposta(DETALHES));
    const r = await buscarVideos("exercícios neuro", "equilíbrio");
    expect(r).toEqual({
      ok: true,
      videos: [{ youtubeId: "abcdefghijk", titulo: "Equilíbrio", canal: "Canal", duracaoSeg: 372, miniatura: "https://i.ytimg.com/x.jpg" }],
    });
    const url1 = new URL(String(fetchFalso.mock.calls[0][0]));
    expect(url1.pathname).toMatch(/\/search$/);
    expect(url1.searchParams.get("q")).toBe("exercícios neuro equilíbrio");
    expect(url1.searchParams.get("type")).toBe("video");
    expect(url1.searchParams.get("videoEmbeddable")).toBe("true");
    expect(url1.searchParams.get("maxResults")).toBe("12");
    expect(url1.searchParams.get("relevanceLanguage")).toBe("pt");
    const url2 = new URL(String(fetchFalso.mock.calls[1][0]));
    expect(url2.pathname).toMatch(/\/videos$/);
    expect(url2.searchParams.get("part")).toBe("contentDetails");
    expect(url2.searchParams.get("id")).toBe("abcdefghijk");
    expect(fetchFalso.mock.calls[0][1]).toMatchObject({ next: { revalidate: 86400 } });
  });

  it("busca sem resultados não chama a segunda API", async () => {
    fetchFalso.mockResolvedValueOnce(resposta({ items: [] }));
    expect(await buscarVideos("termos", "")).toEqual({ ok: true, videos: [] });
    expect(fetchFalso).toHaveBeenCalledTimes(1);
  });
});
