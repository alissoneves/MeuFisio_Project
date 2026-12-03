import "server-only";
import { lerRespostaBusca, montarConsulta, type VideoEncontrado } from "@/lib/youtube-busca";

export type ResultadoBusca =
  | { ok: true; videos: VideoEncontrado[] }
  | { ok: false; motivo: "sem_chave" | "cota" | "falha" | "consulta_invalida"; mensagem: string };

const UM_DIA_SEG = 86400;
const MSG_FALHA = "Não foi possível buscar no YouTube agora. Tente de novo.";

const falha = (motivo: Extract<ResultadoBusca, { ok: false }>["motivo"], mensagem: string): ResultadoBusca => ({ ok: false, motivo, mensagem });

async function pedir(caminho: string, parametros: Record<string, string>, chave: string): Promise<Response> {
  const base = process.env.YOUTUBE_API_BASE || "https://www.googleapis.com/youtube/v3";
  const url = new URL(`${base}/${caminho}`);
  for (const [k, v] of Object.entries({ ...parametros, key: chave })) url.searchParams.set(k, v);
  return fetch(url, { next: { revalidate: UM_DIA_SEG } });
}

/** Busca vídeos incorporáveis; a chave fica só aqui e nenhuma mensagem devolvida a carrega. */
export async function buscarVideos(termosDaCategoria: string, consultaLivre: string): Promise<ResultadoBusca> {
  const chave = process.env.YOUTUBE_API_KEY;
  if (!chave) return falha("sem_chave", "A busca no YouTube ainda não foi configurada (falta a chave da API).");
  const consulta = montarConsulta(termosDaCategoria, consultaLivre);
  if (!consulta) return falha("consulta_invalida", "Digite uma busca de até 150 caracteres.");
  try {
    const busca = await pedir(
      "search",
      { part: "snippet", type: "video", videoEmbeddable: "true", maxResults: "12", relevanceLanguage: "pt", q: consulta },
      chave,
    );
    if (!busca.ok) {
      const corpo = (await busca.json().catch(() => null)) as { error?: { errors?: { reason?: string }[] } } | null;
      if (busca.status === 403 && corpo?.error?.errors?.some((e) => e.reason === "quotaExceeded")) {
        return falha("cota", "Limite diário do YouTube atingido. Volta amanhã.");
      }
      return falha("falha", MSG_FALHA);
    }
    const dadosBusca: unknown = await busca.json();
    const ids = lerRespostaBusca(dadosBusca, {}).map((v) => v.youtubeId);
    if (ids.length === 0) return { ok: true, videos: [] };
    const det = await pedir("videos", { part: "contentDetails", id: ids.join(",") }, chave);
    const dadosDetalhes: unknown = det.ok ? await det.json() : {};
    return { ok: true, videos: lerRespostaBusca(dadosBusca, dadosDetalhes) };
  } catch {
    return falha("falha", MSG_FALHA);
  }
}
