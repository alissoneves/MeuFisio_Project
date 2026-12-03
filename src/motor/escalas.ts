import type { Escala, Faixa } from "@/conteudo/schema";

/* Funções puras: sem I/O, relógio ou aleatoriedade. */

export type ResultadoEscala = {
  total: number;
  maximo: number;
  respondidos: number;
  completo: boolean;
  faixa: Faixa | null;
};

/**
 * Soma os itens respondidos. Valor que não consta nas opções do item é tratado
 * como não respondido. `faixa` só existe quando todos os itens foram respondidos.
 * Escala protegida (sem itens publicados) retorna zeros: a UI mostra só nome e referência.
 */
export function calcularEscala(escala: Escala, respostas: Record<string, number>): ResultadoEscala {
  const itens = escala.licenca === "protegida" ? [] : (escala.itens ?? []);
  let total = 0;
  let maximo = 0;
  let respondidos = 0;
  for (const item of itens) {
    maximo += Math.max(...item.opcoes.map((o) => o.valor));
    const valor = respostas[item.id];
    if (typeof valor === "number" && item.opcoes.some((o) => o.valor === valor)) {
      total += valor;
      respondidos++;
    }
  }
  const completo = itens.length > 0 && respondidos === itens.length;
  const faixa = completo ? (escala.faixas.find((f) => total >= f.min && total <= f.max) ?? null) : null;
  return { total, maximo, respondidos, completo, faixa };
}
