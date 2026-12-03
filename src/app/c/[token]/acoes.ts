"use server";

import { buscarPorToken } from "@/lib/links-servidor";
import { criarClienteAdmin } from "@/lib/supabase/admin";

type Resultado = "ok" | "invalido";

/** Só atendimento ainda em aberto pode ser alterado pelo paciente, mesmo se o status mudar entre a leitura e a gravação. */
const STATUS_EM_ABERTO = ["agendado", "confirmado"];

/** O paciente confirma pelo link. Idempotente: confirmar de novo não grava nada. */
export async function confirmarPresenca(token: string): Promise<Resultado> {
  const dados = await buscarPorToken(token);
  if (!dados) return "invalido";
  if (dados.status === "confirmado") return "ok";
  const { data, error } = await criarClienteAdmin()
    .from("atendimentos")
    .update({ status: "confirmado" })
    .eq("id", dados.atendimentoId)
    .eq("org_id", dados.orgId)
    .in("status", STATUS_EM_ABERTO)
    .select("id");
  return error || !data || data.length === 0 ? "invalido" : "ok";
}

/** O paciente pede para remarcar: o profissional vê o aviso; o status continua como estava. */
export async function pedirRemarcacao(token: string): Promise<Resultado> {
  const dados = await buscarPorToken(token);
  if (!dados) return "invalido";
  const { data, error } = await criarClienteAdmin()
    .from("atendimentos")
    .update({ remarcacao_pedida_em: new Date().toISOString() })
    .eq("id", dados.atendimentoId)
    .eq("org_id", dados.orgId)
    .in("status", STATUS_EM_ABERTO)
    .select("id");
  return error || !data || data.length === 0 ? "invalido" : "ok";
}
