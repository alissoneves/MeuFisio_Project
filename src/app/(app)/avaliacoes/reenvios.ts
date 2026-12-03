"use server";

import { revalidatePath } from "next/cache";
import { hojeSP } from "@/lib/agenda";
import { ESCALAS_PACIENTE } from "@/lib/avaliacoes";
import { obterEscala } from "@/lib/escalas-servidor";
import { exigirOrganizacao } from "@/lib/organizacao";
import type { ResultadoAcao } from "@/lib/pacientes";
import { INTERVALOS_REENVIO, proximaData } from "@/lib/reenvios";
import { criarClienteServidor } from "@/lib/supabase/servidor";

const ERRO_GERAL = "Não foi possível salvar. Tente novamente.";
const erroForm = (mensagem = ERRO_GERAL): ResultadoAcao => ({ ok: false, erros: { _form: mensagem } });

export type ReenvioDoPaciente = { escala_id: string; intervalo_dias: number; proximo_em: string };
export type LembreteDeHoje = { id: string; pacienteId: string; paciente: string; escalaId: string; escala: string };

/** Programa (ou muda) o lembrete de reenvio; `null` cancela. É lembrete: o envio continua manual, pelo WhatsApp. */
export async function programarReenvio(pacienteId: string, escalaId: string, intervalo: number | null): Promise<ResultadoAcao> {
  if (!ESCALAS_PACIENTE.includes(escalaId)) return erroForm("Esta escala não pode ser enviada ao paciente.");
  if (intervalo !== null && !(INTERVALOS_REENVIO as readonly number[]).includes(intervalo)) return erroForm("Escolha 7, 14 ou 30 dias.");
  const org = await exigirOrganizacao();
  const supabase = await criarClienteServidor();

  if (intervalo === null) {
    const { error } = await supabase
      .from("reenvios_programados")
      .delete()
      .eq("org_id", org.id)
      .eq("paciente_id", pacienteId)
      .eq("escala_id", escalaId);
    if (error) return erroForm();
    revalidatePath("/pacientes");
    return { ok: true, id: pacienteId };
  }

  const { data: paciente } = await supabase.from("pacientes").select("id, ativo").eq("id", pacienteId).eq("org_id", org.id).maybeSingle();
  if (!paciente || !(paciente as { ativo: boolean }).ativo) return erroForm("Paciente não encontrado ou arquivado.");

  const proximo_em = proximaData(hojeSP(new Date()), intervalo);
  const { data: existente } = await supabase
    .from("reenvios_programados")
    .select("id")
    .eq("org_id", org.id)
    .eq("paciente_id", pacienteId)
    .eq("escala_id", escalaId)
    .maybeSingle();
  const atualizar = (id: string) =>
    supabase.from("reenvios_programados").update({ intervalo_dias: intervalo, proximo_em }).eq("id", id).eq("org_id", org.id);
  let { error } = existente
    ? await atualizar((existente as { id: string }).id)
    : await supabase
        .from("reenvios_programados")
        .insert({ org_id: org.id, paciente_id: pacienteId, escala_id: escalaId, intervalo_dias: intervalo, proximo_em });
  if (!existente && error?.code === "23505") {
    // Outro salvamento criou o lembrete no meio do caminho: relê e atualiza em vez de dar erro.
    const { data: criado } = await supabase
      .from("reenvios_programados")
      .select("id")
      .eq("org_id", org.id)
      .eq("paciente_id", pacienteId)
      .eq("escala_id", escalaId)
      .maybeSingle();
    if (criado) ({ error } = await atualizar((criado as { id: string }).id));
  }
  if (error) return erroForm();
  revalidatePath("/pacientes");
  revalidatePath("/");
  return { ok: true, id: pacienteId };
}

export async function reenviosDoPaciente(pacienteId: string): Promise<ReenvioDoPaciente[]> {
  const org = await exigirOrganizacao();
  const supabase = await criarClienteServidor();
  const { data } = await supabase
    .from("reenvios_programados")
    .select("escala_id, intervalo_dias, proximo_em")
    .eq("org_id", org.id)
    .eq("paciente_id", pacienteId);
  return (data ?? []) as ReenvioDoPaciente[];
}

/** Lembretes que venceram até hoje, só de pacientes ativos. */
export async function lembretesDeHoje(): Promise<LembreteDeHoje[]> {
  const org = await exigirOrganizacao();
  const supabase = await criarClienteServidor();
  const { data } = await supabase
    .from("reenvios_programados")
    .select("id, paciente_id, escala_id, proximo_em, pacientes(nome, ativo)")
    .eq("org_id", org.id)
    .lte("proximo_em", hojeSP(new Date()))
    .order("proximo_em");
  type Linha = { id: string; paciente_id: string; escala_id: string; pacientes: { nome: string; ativo: boolean } | null };
  const linhas = ((data ?? []) as unknown as Linha[]).filter((l) => l.pacientes?.ativo);
  return Promise.all(
    linhas.map(async (l) => ({
      id: l.id,
      pacienteId: l.paciente_id,
      paciente: l.pacientes!.nome,
      escalaId: l.escala_id,
      escala: (await obterEscala(l.escala_id).catch(() => null))?.nome ?? l.escala_id,
    })),
  );
}
