"use server";

import { revalidatePath } from "next/cache";
import { lerModelo, lerPreenchimento, type CampoModelo, type CampoPreenchido } from "@/lib/fichas";
import { exigirOrganizacao } from "@/lib/organizacao";
import type { ResultadoAcao } from "@/lib/pacientes";
import { criarClienteServidor } from "@/lib/supabase/servidor";

const ERRO_GERAL = "Não foi possível salvar. Tente novamente.";
const erroForm = (mensagem = ERRO_GERAL): ResultadoAcao => ({ ok: false, erros: { _form: mensagem } });

export type ModeloFicha = { id: string; nome: string; campos: CampoModelo[]; ativo: boolean };
export type FichaPreenchida = { id: string; nome_modelo: string; campos: CampoPreenchido[]; criado_em: string };

export async function listarModelos(incluirArquivados = false): Promise<ModeloFicha[]> {
  const org = await exigirOrganizacao();
  const supabase = await criarClienteServidor();
  let consulta = supabase.from("modelos_ficha").select("id, nome, campos, ativo").eq("org_id", org.id);
  if (!incluirArquivados) consulta = consulta.eq("ativo", true);
  const { data } = await consulta.order("nome");
  return (data ?? []) as ModeloFicha[];
}

export async function criarModelo(entrada: unknown): Promise<ResultadoAcao> {
  const org = await exigirOrganizacao();
  const lido = lerModelo(entrada);
  if (!lido.ok) return { ok: false, erros: lido.erros };
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase.from("modelos_ficha").insert({ org_id: org.id, ...lido.dados }).select("id").single();
  if (error || !data) return erroForm();
  revalidatePath("/mais/fichas");
  return { ok: true, id: (data as { id: string }).id };
}

/** Só o modelo muda: fichas já preenchidas guardam a própria cópia dos campos. */
export async function atualizarModelo(id: string, entrada: unknown): Promise<ResultadoAcao> {
  const org = await exigirOrganizacao();
  const lido = lerModelo(entrada);
  if (!lido.ok) return { ok: false, erros: lido.erros };
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase.from("modelos_ficha").update(lido.dados).eq("id", id).eq("org_id", org.id).select("id");
  if (error) return erroForm();
  if (!data || (data as unknown[]).length === 0) return erroForm("Ficha não encontrada.");
  revalidatePath("/mais/fichas");
  return { ok: true, id };
}

export async function arquivarModelo(id: string, ativo: boolean): Promise<ResultadoAcao> {
  const org = await exigirOrganizacao();
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase.from("modelos_ficha").update({ ativo }).eq("id", id).eq("org_id", org.id).select("id");
  if (error) return erroForm();
  if (!data || (data as unknown[]).length === 0) return erroForm("Ficha não encontrada.");
  revalidatePath("/mais/fichas");
  return { ok: true, id };
}

export async function preencherFicha(pacienteId: string, modeloId: string, valores: Record<string, unknown>): Promise<ResultadoAcao> {
  const org = await exigirOrganizacao();
  const supabase = await criarClienteServidor();
  const { data: modelo } = await supabase
    .from("modelos_ficha")
    .select("id, nome, campos")
    .eq("id", modeloId)
    .eq("org_id", org.id)
    .eq("ativo", true)
    .maybeSingle();
  if (!modelo) return erroForm("Ficha não encontrada.");
  const { data: paciente } = await supabase.from("pacientes").select("id, ativo").eq("id", pacienteId).eq("org_id", org.id).maybeSingle();
  if (!paciente || !(paciente as { ativo: boolean }).ativo) return erroForm("Paciente não encontrado ou arquivado.");

  const m = modelo as { nome: string; campos: CampoModelo[] };
  const lido = lerPreenchimento(m.campos, valores);
  if (!lido.ok) return { ok: false, erros: lido.erros };
  const { data, error } = await supabase
    .from("fichas_preenchidas")
    .insert({ org_id: org.id, paciente_id: pacienteId, modelo_id: modeloId, nome_modelo: m.nome, campos: lido.copia })
    .select("id")
    .single();
  if (error || !data) return erroForm();
  revalidatePath("/pacientes");
  return { ok: true, id: (data as { id: string }).id };
}

export async function fichasDoPaciente(pacienteId: string): Promise<FichaPreenchida[]> {
  const org = await exigirOrganizacao();
  const supabase = await criarClienteServidor();
  const { data } = await supabase
    .from("fichas_preenchidas")
    .select("id, nome_modelo, campos, criado_em")
    .eq("org_id", org.id)
    .eq("paciente_id", pacienteId)
    .order("criado_em", { ascending: false });
  return (data ?? []) as FichaPreenchida[];
}
