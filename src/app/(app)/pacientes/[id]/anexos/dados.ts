import "server-only";
import { exigirOrganizacao } from "@/lib/organizacao";
import { criarClienteServidor } from "@/lib/supabase/servidor";
import type { AnexoResumo } from "../AnexosDoPaciente";

/** Anexos do paciente, do mais recente ao mais antigo (a RLS e o filtro de organização valem juntos). */
export async function anexosDoPaciente(pacienteId: string): Promise<AnexoResumo[]> {
  const org = await exigirOrganizacao();
  const supabase = await criarClienteServidor();
  const { data } = await supabase
    .from("anexos")
    .select("id, nome, tipo, tamanho, criado_em")
    .eq("org_id", org.id)
    .eq("paciente_id", pacienteId)
    .order("criado_em", { ascending: false });
  return (data ?? []) as AnexoResumo[];
}
