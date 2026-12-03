import "server-only";
import { hojeSP } from "@/lib/agenda";
import { proximaData } from "@/lib/reenvios";
import type { criarClienteServidor } from "@/lib/supabase/servidor";

type Cliente = Awaited<ReturnType<typeof criarClienteServidor>>;

/**
 * Depois de enviar o questionário, o lembrete daquele paciente e escala (se houver) vai para hoje + intervalo e sai
 * de Hoje. É um efeito colateral: uma falha aqui nunca derruba o envio.
 */
export async function avancarLembrete(supabase: Cliente, orgId: string, pacienteId: string, escalaId: string): Promise<void> {
  try {
    const { data } = await supabase
      .from("reenvios_programados")
      .select("id, intervalo_dias")
      .eq("org_id", orgId)
      .eq("paciente_id", pacienteId)
      .eq("escala_id", escalaId)
      .maybeSingle();
    if (!data) return;
    const l = data as { id: string; intervalo_dias: number };
    await supabase
      .from("reenvios_programados")
      .update({ proximo_em: proximaData(hojeSP(new Date()), l.intervalo_dias) })
      .eq("id", l.id)
      .eq("org_id", orgId);
  } catch {
    // Sem efeito no envio.
  }
}
