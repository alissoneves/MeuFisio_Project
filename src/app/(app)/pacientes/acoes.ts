"use server";

import { redirect } from "next/navigation";
import { exigirOrganizacao } from "@/lib/organizacao";
import {
  dadosDoFormulario,
  errosPorCampo,
  esquemaPaciente,
  type DadosPaciente,
  type Paciente,
  type ResultadoAcao,
  type ResumoPaciente,
} from "@/lib/pacientes";
import { criarClienteServidor } from "@/lib/supabase/servidor";

const ERRO_GERAL = "Não foi possível salvar. Tente novamente.";

/** O consentimento vira `consentimento_em` no cadastro: não é uma coluna. */
function semConsentimento(dados: DadosPaciente) {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { consentimento, ...campos } = dados;
  return campos;
}

export async function criarPaciente(form: FormData): Promise<ResultadoAcao> {
  const org = await exigirOrganizacao();
  const lido = esquemaPaciente(org.segmento).safeParse(dadosDoFormulario(form));
  if (!lido.success) return { ok: false, erros: errosPorCampo(lido.error) };

  const campos = semConsentimento(lido.data);
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase
    .from("pacientes")
    .insert({ ...campos, org_id: org.id, consentimento_em: new Date().toISOString() })
    .select("id")
    .single();
  if (error || !data) return { ok: false, erros: { _form: ERRO_GERAL } };
  redirect(`/pacientes/${data.id}`);
}

export async function atualizarPaciente(id: string, form: FormData): Promise<ResultadoAcao> {
  const org = await exigirOrganizacao();
  // O consentimento já foi registrado no cadastro: o formulário de edição não o pede de novo.
  const lido = esquemaPaciente(org.segmento).safeParse({ ...dadosDoFormulario(form), consentimento: true });
  if (!lido.success) return { ok: false, erros: errosPorCampo(lido.error) };

  const campos = semConsentimento(lido.data);
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase
    .from("pacientes")
    .update(campos)
    .eq("id", id)
    .eq("org_id", org.id)
    .select("id")
    .maybeSingle();
  if (error) return { ok: false, erros: { _form: ERRO_GERAL } };
  if (!data) return { ok: false, erros: { _form: "Paciente não encontrado." } };
  redirect(`/pacientes/${id}`);
}

/** Pacientes não são apagados: ficam arquivados e saem da lista. */
export async function arquivarPaciente(id: string): Promise<void> {
  const org = await exigirOrganizacao();
  const supabase = await criarClienteServidor();
  await supabase.from("pacientes").update({ ativo: false }).eq("id", id).eq("org_id", org.id);
  redirect("/pacientes");
}

export async function reativarPaciente(id: string): Promise<void> {
  const org = await exigirOrganizacao();
  const supabase = await criarClienteServidor();
  await supabase.from("pacientes").update({ ativo: true }).eq("id", id).eq("org_id", org.id);
  redirect(`/pacientes/${id}`);
}

function escaparLike(q: string): string {
  return q.replace(/[\\%_]/g, (c) => `\\${c}`);
}

export async function buscarPacientes(q: string, incluirArquivados = false): Promise<ResumoPaciente[]> {
  await exigirOrganizacao();
  const supabase = await criarClienteServidor();
  let consulta = supabase.from("pacientes").select("id, nome, telefone, bairro, ativo");
  if (!incluirArquivados) consulta = consulta.eq("ativo", true);
  const termo = q.trim();
  if (termo) consulta = consulta.ilike("nome", `%${escaparLike(termo)}%`);
  const { data } = await consulta.order("nome").limit(100);
  return (data ?? []) as ResumoPaciente[];
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Quem pode receber um atendimento: todos os ativos (sem o corte da busca) e, se vier da ficha, o paciente pedido. */
export async function pacientesParaAgendar(incluirId?: string): Promise<{ id: string; nome: string }[]> {
  await exigirOrganizacao();
  const supabase = await criarClienteServidor();
  let consulta = supabase.from("pacientes").select("id, nome");
  consulta =
    incluirId && UUID.test(incluirId) ? consulta.or(`ativo.eq.true,id.eq.${incluirId}`) : consulta.eq("ativo", true);
  const { data } = await consulta.order("nome").limit(1000);
  return (data ?? []) as { id: string; nome: string }[];
}

export async function obterPaciente(id: string): Promise<Paciente | null> {
  const org = await exigirOrganizacao();
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase.from("pacientes").select("*").eq("id", id).eq("org_id", org.id).maybeSingle();
  if (error || !data) return null;
  return data as unknown as Paciente;
}
