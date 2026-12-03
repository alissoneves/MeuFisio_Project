/**
 * Rotas das telas de criar/abrir caso. São páginas fixas: o id do caso e os
 * filtros vão na query e são lidos no navegador, para que o service worker
 * possa guardar cada tela uma vez e abri-la offline com qualquer caso (I7).
 */

function comQuery(caminho: string, params: Record<string, string | null | undefined>): string {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v) qs.set(k, v);
  const s = qs.toString();
  return s ? `${caminho}?${s}` : caminho;
}

export const rotaInvestigacao = (casoId: string) => comQuery("/investigar/caso", { id: casoId });

export const rotaAvaliacao = (casoId: string) => comQuery("/avaliar/caso", { id: casoId });

export const rotaNovaInvestigacao = (p: { texto?: string | null; regiao?: string | null; lado?: string | null }) =>
  comQuery("/investigar/novo", { texto: p.texto, regiao: p.regiao, lado: p.lado });

export const rotaNovaAvaliacao = (diagnosticoId: string, texto?: string | null) =>
  comQuery("/avaliar/nova", { diagnostico: diagnosticoId, texto });
