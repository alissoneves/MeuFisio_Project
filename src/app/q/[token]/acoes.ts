"use server";

import { responderQuestionario } from "@/lib/questionario-servidor";

/** O paciente envia as respostas pelo link; o escore é calculado no servidor. */
export async function enviarRespostas(token: string, respostas: Record<string, number>): Promise<"ok" | "invalido"> {
  if (typeof token !== "string" || typeof respostas !== "object" || respostas === null) return "invalido";
  return responderQuestionario(token, respostas);
}
