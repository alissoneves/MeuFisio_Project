import { lerYoutube } from "@/lib/exercicios";

export const CATEGORIAS_INICIAIS: { nome: string; termos: string }[] = [
  { nome: "Neuro", termos: "exercícios fisioterapia neurológica" },
  { nome: "Ortopedia", termos: "exercícios fisioterapia ortopédica" },
  { nome: "Respiratório", termos: "exercícios respiratórios fisioterapia" },
  { nome: "Idoso", termos: "exercícios fisioterapia para idosos" },
  { nome: "Pilates", termos: "exercícios de pilates fisioterapia" },
];

export type VideoEncontrado = {
  youtubeId: string;
  titulo: string;
  canal: string;
  duracaoSeg: number | null;
  miniatura: string;
};

const LIMITE_LIVRE = 100;

export function duracaoISOParaSegundos(iso: string): number | null {
  const m = /^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(iso);
  if (!m) return null;
  const total = Number(m[1] ?? 0) * 3600 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0);
  return total > 0 ? total : null;
}

export function formatarDuracao(seg: number | null): string {
  if (seg === null) return "";
  const h = Math.floor(seg / 3600);
  const min = Math.floor((seg % 3600) / 60);
  const s = String(seg % 60).padStart(2, "0");
  return h > 0 ? `${h}:${String(min).padStart(2, "0")}:${s}` : `${min}:${s}`;
}

const ENTIDADES: Record<string, string> = { "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": '"', "&#39;": "'" };

export function decodificarEntidades(t: string): string {
  return t.replace(/&(?:amp|lt|gt|quot|#39);/g, (e) => ENTIDADES[e]);
}

export function montarConsulta(termosDaCategoria: string, consultaLivre: string): string | null {
  const livre = consultaLivre.trim();
  if (livre.length > LIMITE_LIVRE) return null;
  const consulta = [termosDaCategoria.trim(), livre].filter(Boolean).join(" ");
  return consulta || null;
}

type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj => (v && typeof v === "object" ? (v as Obj) : {});
const texto = (v: unknown): string => (typeof v === "string" ? v : "");

export function lerRespostaBusca(busca: unknown, detalhes: unknown): VideoEncontrado[] {
  const duracoes = new Map<string, number | null>();
  const itensDetalhe = obj(detalhes).items;
  if (Array.isArray(itensDetalhe)) {
    for (const d of itensDetalhe) duracoes.set(texto(obj(d).id), duracaoISOParaSegundos(texto(obj(obj(d).contentDetails).duration)));
  }
  const itens = obj(busca).items;
  if (!Array.isArray(itens)) return [];
  const videos: VideoEncontrado[] = [];
  for (const item of itens) {
    const id = lerYoutube(texto(obj(obj(item).id).videoId));
    if (!id) continue;
    const snippet = obj(obj(item).snippet);
    videos.push({
      youtubeId: id,
      titulo: decodificarEntidades(texto(snippet.title)),
      canal: decodificarEntidades(texto(snippet.channelTitle)),
      duracaoSeg: duracoes.get(id) ?? null,
      miniatura: texto(obj(obj(snippet.thumbnails).medium).url),
    });
  }
  return videos;
}
