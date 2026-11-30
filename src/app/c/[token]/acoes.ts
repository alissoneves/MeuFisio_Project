"use server";

import { buscarPorToken } from "@/lib/links-servidor";
import { criarClienteAdmin } from "@/lib/supabase/admin";

type Resultado = "ok" | "invalido";

/** O paciente confirma pelo link. Idempotente: confirmar de novo não grava nada. */
export async function confirmarPresenca(token: string): Promise<Resultado> {
  const dados = await buscarPorToken(token);
  if (!dados) return "invalido";
  if (dados.status === "confirmado") return "ok";
  const { error } = await criarClienteAdmin()
    .from("atendimentos")
    .update({ status: "confirmado" })
    .eq("id", dados.atendimentoId)
    .eq("org_id", dados.orgId);
  return error ? "invalido" : "ok";
}

/** O paciente pede para remarcar: o profissional vê o aviso; o status continua como estava. */
export async function pedirRemarcacao(token: string): Promise<Resultado> {
  const dados = await buscarPorToken(token);
  if (!dados) return "invalido";
  const { error } = await criarClienteAdmin()
    .from("atendimentos")
    .update({ remarcacao_pedida_em: new Date().toISOString() })
    .eq("id", dados.atendimentoId)
    .eq("org_id", dados.orgId);
  return error ? "invalido" : "ok";
}
