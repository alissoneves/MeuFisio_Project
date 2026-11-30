"use server";

import { registrarExecucao } from "@/lib/programa-servidor";

/** O paciente registra o dia pelo link: o servidor revalida o token, o dia de treino, os itens e a dor. */
export async function enviarExecucao(
  token: string,
  itensFeitos: string[],
  dor: number | null,
  comentario: string | null,
): Promise<"ok" | "invalido"> {
  if (typeof token !== "string") return "invalido";
  return registrarExecucao(token, itensFeitos, dor, comentario);
}
