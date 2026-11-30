import type { Escala } from "@/conteudo/schema";

/** Escalas que o paciente responde sozinho pelo link: as demais são testes aplicados pelo profissional. */
export const ESCALAS_PACIENTE: readonly string[] = ["end_dor"];

export type Pontuacao = { total: number; maximo: number; faixa: string | null };

/** Soma as respostas só quando todas são válidas: item existente, valor dentro das opções, nenhum item faltando. */
export function pontuar(escala: Escala, respostas: Record<string, number>): Pontuacao | null {
  if (escala.licenca !== "livre" || !escala.itens || escala.itens.length === 0) return null;
  const ids = new Set(escala.itens.map((i) => i.id));
  if (Object.keys(respostas).some((k) => !ids.has(k))) return null;
  let total = 0;
  let maximo = 0;
  for (const item of escala.itens) {
    const valor = respostas[item.id];
    if (typeof valor !== "number" || !item.opcoes.some((o) => o.valor === valor)) return null;
    total += valor;
    maximo += Math.max(...item.opcoes.map((o) => o.valor));
  }
  const faixa = escala.faixas.find((f) => total >= f.min && total <= f.max);
  return { total, maximo, faixa: faixa?.interpretacao ?? null };
}

/** Diferença para a avaliação anterior da mesma escala; a primeira não tem "antes". */
export function variacao(atual: number, anterior: number | null): number | null {
  return anterior === null ? null : atual - anterior;
}

export type LinhaAvaliacao = {
  id: string;
  escala_id: string;
  total: number;
  maximo: number;
  faixa: string | null;
  origem: "profissional" | "paciente";
  criado_em: string;
};

export type PontoEvolucao = LinhaAvaliacao & { variacao: number | null };

/** Histórico por escala, do mais antigo ao mais recente, cada ponto com a variação para o anterior. */
export function agruparPorEscala(linhas: LinhaAvaliacao[]): { escala_id: string; pontos: PontoEvolucao[] }[] {
  const mapa = new Map<string, LinhaAvaliacao[]>();
  for (const l of linhas) mapa.set(l.escala_id, [...(mapa.get(l.escala_id) ?? []), l]);
  return [...mapa.entries()].map(([escala_id, ls]) => {
    const ordenadas = [...ls].sort((a, b) => a.criado_em.localeCompare(b.criado_em));
    return {
      escala_id,
      pontos: ordenadas.map((l, i) => ({ ...l, variacao: variacao(l.total, i === 0 ? null : ordenadas[i - 1].total) })),
    };
  });
}
