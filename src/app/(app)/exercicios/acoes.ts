"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { hojeSP, somarDias } from "@/lib/agenda";
import { alertasDoPrograma, esquemaExercicio, lerPrograma } from "@/lib/exercicios";
import { gerarToken, hashToken } from "@/lib/links";
import { exigirOrganizacao } from "@/lib/organizacao";
import { errosPorCampo, type ResultadoAcao } from "@/lib/pacientes";
import { criarClienteServidor } from "@/lib/supabase/servidor";

const ERRO_GERAL = "Não foi possível salvar. Tente novamente.";
const VALIDADE_LINK_DIAS = 180;

export type ExercicioDaBiblioteca = {
  id: string;
  nome: string;
  regiao: string | null;
  objetivo: string | null;
  nivel: string | null;
  instrucoes: string | null;
  cuidados: string | null;
  youtube_id: string | null;
};

export async function criarExercicio(form: FormData): Promise<ResultadoAcao> {
  const org = await exigirOrganizacao();
  const dados: Record<string, unknown> = {};
  for (const [chave, valor] of form.entries()) if (typeof valor === "string") dados[chave] = valor;
  const lido = esquemaExercicio().safeParse(dados);
  if (!lido.success) return { ok: false, erros: errosPorCampo(lido.error) };
  const supabase = await criarClienteServidor();
  const { error } = await supabase.from("exercicios").insert({ org_id: org.id, ...lido.data });
  if (error?.code === "23505") return { ok: false, erros: { video: "Este vídeo já está na biblioteca." } };
  if (error) return { ok: false, erros: { _form: ERRO_GERAL } };
  redirect("/exercicios");
}

export async function listarExercicios(): Promise<ExercicioDaBiblioteca[]> {
  const org = await exigirOrganizacao();
  const supabase = await criarClienteServidor();
  const { data } = await supabase
    .from("exercicios")
    .select("id, nome, regiao, objetivo, nivel, instrucoes, cuidados, youtube_id")
    .eq("org_id", org.id)
    .eq("ativo", true)
    .order("nome");
  return (data ?? []) as ExercicioDaBiblioteca[];
}

/** Programa e itens são gravados numa só transação (função do banco, com a RLS de quem chama). */
export async function criarPrograma(pacienteId: string, entrada: unknown): Promise<ResultadoAcao> {
  const org = await exigirOrganizacao();
  const lido = lerPrograma(entrada);
  if (!lido.ok) return { ok: false, erros: lido.erros };
  const d = lido.dados;
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase.rpc("criar_programa", {
    p_org: org.id,
    p_paciente: pacienteId,
    p_nome: d.nome,
    p_observacoes: d.observacoes,
    p_inicio: d.inicio,
    p_fim: d.fim,
    p_dias: d.dias_semana,
    p_itens: d.itens,
  });
  if (error || !data) return { ok: false, erros: { _form: ERRO_GERAL } };
  revalidatePath("/pacientes");
  return { ok: true, id: data as string };
}

export type ProgramaDoPaciente = {
  id: string;
  nome: string;
  observacoes: string | null;
  inicio: string;
  fim: string | null;
  dias_semana: number[];
  ativo: boolean;
  programa_itens: {
    id: string;
    ordem: number;
    series: number | null;
    repeticoes: number | null;
    tempo_seg: number | null;
    carga: string | null;
    exercicios: { nome: string } | null;
  }[];
  registros_execucao: { data: string; dor: number | null; comentario: string | null }[];
};

export async function programasDoPaciente(pacienteId: string): Promise<ProgramaDoPaciente[]> {
  const org = await exigirOrganizacao();
  const supabase = await criarClienteServidor();
  const { data } = await supabase
    .from("programas")
    .select(
      "id, nome, observacoes, inicio, fim, dias_semana, ativo, " +
        "programa_itens(id, ordem, series, repeticoes, tempo_seg, carga, exercicios(nome)), " +
        "registros_execucao(data, dor, comentario)",
    )
    .eq("org_id", org.id)
    .eq("paciente_id", pacienteId)
    .order("criado_em", { ascending: false });
  return (data ?? []) as unknown as ProgramaDoPaciente[];
}

export async function encerrarPrograma(id: string): Promise<void> {
  const org = await exigirOrganizacao();
  const supabase = await criarClienteServidor();
  const { data: programa } = await supabase.from("programas").select("inicio, fim").eq("id", id).eq("org_id", org.id).maybeSingle();
  if (!programa) return;
  // O fim fica em hoje (ou no que já era antes), nunca antes do início: a adesão não cai depois de encerrar.
  const { inicio, fim } = programa as { inicio: string; fim: string | null };
  const hoje = hojeSP(new Date());
  const fimFinal = [fim ?? hoje, hoje].sort()[0];
  await supabase
    .from("programas")
    .update({ ativo: false, fim: fimFinal < inicio ? inicio : fimFinal })
    .eq("id", id)
    .eq("org_id", org.id);
  revalidatePath("/pacientes");
}

/** Link `/p/<token>` do programa (180 dias); o banco guarda só o hash e o link só vale enquanto o programa estiver ativo. */
export async function criarLinkPrograma(programaId: string): Promise<{ ok: true; caminho: string } | { ok: false; erro: string }> {
  const org = await exigirOrganizacao();
  const supabase = await criarClienteServidor();
  const { data: programa } = await supabase
    .from("programas")
    .select("id")
    .eq("id", programaId)
    .eq("org_id", org.id)
    .eq("ativo", true)
    .maybeSingle();
  if (!programa) return { ok: false, erro: "Programa não encontrado ou encerrado." };
  const token = gerarToken();
  const { error } = await supabase.from("links_publicos").insert({
    token_hash: hashToken(token),
    org_id: org.id,
    tipo: "p",
    alvo_id: programaId,
    expira_em: new Date(Date.now() + VALIDADE_LINK_DIAS * 86_400_000).toISOString(),
  });
  if (error) return { ok: false, erro: ERRO_GERAL };
  return { ok: true, caminho: `/p/${token}` };
}

export type AlertaMonitoramento = { programaId: string; pacienteId: string; paciente: string; tipo: "sem_registro" | "dor_subiu" };

/** Programas ativos com 7 dias sem registro ou com a dor média da semana 2 pontos acima da anterior. */
export async function alertasDeMonitoramento(): Promise<AlertaMonitoramento[]> {
  const org = await exigirOrganizacao();
  const supabase = await criarClienteServidor();
  const hoje = hojeSP(new Date());
  const { data } = await supabase
    .from("programas")
    .select("id, paciente_id, inicio, fim, dias_semana, pacientes!inner(nome), registros_execucao(data, dor)")
    .eq("org_id", org.id)
    .eq("ativo", true)
    .eq("pacientes.ativo", true) // paciente arquivado não gera alerta
    .gte("registros_execucao.data", somarDias(hoje, -14));
  const programas = (data ?? []) as unknown as {
    id: string;
    paciente_id: string;
    inicio: string;
    fim: string | null;
    dias_semana: number[];
    pacientes: { nome: string } | null;
    registros_execucao: { data: string; dor: number | null }[];
  }[];
  const alertas: AlertaMonitoramento[] = [];
  for (const p of programas) {
    if (p.fim && p.fim < hoje) continue;
    const a = alertasDoPrograma({ hoje, programa: p, registros: p.registros_execucao });
    const base = { programaId: p.id, pacienteId: p.paciente_id, paciente: p.pacientes?.nome ?? "Paciente" };
    if (a.semRegistro) alertas.push({ ...base, tipo: "sem_registro" });
    else if (a.dorSubiu) alertas.push({ ...base, tipo: "dor_subiu" });
  }
  return alertas;
}
