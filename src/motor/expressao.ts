import type { Expressao } from "@/conteudo/schema";

/** Avalia `mostrar_se` contra as respostas (perguntaId → opcaoId). `null` = sempre visível. */
export function avaliarExpressao(e: Expressao | null, respostas: Record<string, string>): boolean {
  if (e === null) return true;
  if ("resposta" in e) {
    const r = respostas[e.resposta.pergunta];
    return r !== undefined && e.resposta.em.includes(r);
  }
  if ("todas" in e) return e.todas.every((x) => avaliarExpressao(x, respostas));
  if ("alguma" in e) return e.alguma.some((x) => avaliarExpressao(x, respostas));
  return !avaliarExpressao(e.nao, respostas);
}
