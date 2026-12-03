import type { criarClienteServidor } from "@/lib/supabase/servidor";

type Cliente = Awaited<ReturnType<typeof criarClienteServidor>>;
export type Reserva = { ok: true; id: string } | { ok: false; motivo: "limite" | "erro" };

/**
 * Reserva uma vaga na cota mensal ANTES de chamar a IA: o banco conta e grava numa transação só, sob trava por
 * organização, então pedidos paralelos não passam todos pela contagem. Qualquer falha nega (falha fechada).
 */
export async function reservarUso(supabase: Cliente, orgId: string, tipo: string, limite: number, desde: Date): Promise<Reserva> {
  const { data, error } = await supabase.rpc("reservar_uso_ia", {
    p_org: orgId,
    p_tipo: tipo,
    p_limite: limite,
    p_desde: desde.toISOString(),
  });
  if (error) return { ok: false, motivo: "erro" };
  if (typeof data !== "string") return { ok: false, motivo: "limite" };
  return { ok: true, id: data };
}

/** Preenche os tokens da reserva; só serve de telemetria, então uma falha aqui não derruba a resposta. */
export async function anotarTokens(supabase: Cliente, id: string, entrada: number, saida: number): Promise<void> {
  await supabase.rpc("anotar_tokens_ia", { p_id: id, p_entrada: entrada, p_saida: saida });
}
