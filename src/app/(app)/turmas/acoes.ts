"use server";

import { redirect } from "next/navigation";
import { hojeSP, paraInstante } from "@/lib/agenda";
import { exigirOrganizacao } from "@/lib/organizacao";
import { errosPorCampo, type ResultadoAcao } from "@/lib/pacientes";
import { criarClienteServidor } from "@/lib/supabase/servidor";
import { datasDoMes, esquemaTurma, mesValido } from "@/lib/turmas";

const ERRO_GERAL = "Não foi possível salvar. Tente novamente.";
const SO_PILATES = "Turmas existem só no Pilates.";
const OPCOES_AULAS = { onConflict: "turma_id,paciente_id,inicio", ignoreDuplicates: true };

type Org = Awaited<ReturnType<typeof exigirOrganizacao>>;

/** A organização, se for um estúdio de Pilates; senão nada (turmas não existem nos outros segmentos). */
async function organizacaoPilates(): Promise<Org | null> {
  const org = await exigirOrganizacao();
  return org.segmento === "pilates" ? org : null;
}

function dadosDoFormulario(form: FormData): Record<string, unknown> {
  const dados: Record<string, unknown> = {};
  for (const [chave, valor] of form.entries()) if (typeof valor === "string") dados[chave] = valor;
  return dados;
}

export async function criarTurma(form: FormData): Promise<ResultadoAcao> {
  const org = await organizacaoPilates();
  if (!org) return { ok: false, erros: { _form: SO_PILATES } };
  const lido = esquemaTurma().safeParse(dadosDoFormulario(form));
  if (!lido.success) return { ok: false, erros: errosPorCampo(lido.error) };
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase
    .from("turmas")
    .insert({ ...lido.data, org_id: org.id })
    .select("id")
    .single();
  if (error || !data) return { ok: false, erros: { _form: ERRO_GERAL } };
  redirect(`/turmas/${data.id}`);
}

export async function adicionarAluno(turmaId: string, pacienteId: string): Promise<ResultadoAcao> {
  const org = await organizacaoPilates();
  if (!org) return { ok: false, erros: { _form: SO_PILATES } };
  const supabase = await criarClienteServidor();
  const { data: turma } = await supabase
    .from("turmas")
    .select("capacidade, ativa")
    .eq("id", turmaId)
    .eq("org_id", org.id)
    .maybeSingle();
  if (!turma) return { ok: false, erros: { _form: "Turma não encontrada." } };
  const { data: alunos } = await supabase.from("turma_alunos").select("paciente_id").eq("turma_id", turmaId).is("ate", null);
  const ativos = (alunos ?? []) as { paciente_id: string }[];
  if (ativos.some((a) => a.paciente_id === pacienteId)) return { ok: false, erros: { _form: "Esse aluno já está na turma." } };
  if (ativos.length >= Number((turma as { capacidade: number }).capacidade)) {
    return { ok: false, erros: { _form: "A turma está cheia." } };
  }
  const { error } = await supabase.from("turma_alunos").insert({ org_id: org.id, turma_id: turmaId, paciente_id: pacienteId });
  if (error) return { ok: false, erros: { _form: ERRO_GERAL } };
  return { ok: true, id: turmaId };
}

/** O aluno sai da turma: as aulas futuras ainda abertas dele são canceladas; o histórico fica. */
export async function removerAluno(turmaId: string, pacienteId: string): Promise<void> {
  const org = await organizacaoPilates();
  if (!org) return;
  const supabase = await criarClienteServidor();
  const agora = new Date();
  await supabase
    .from("turma_alunos")
    .update({ ate: hojeSP(agora) })
    .eq("org_id", org.id)
    .eq("turma_id", turmaId)
    .eq("paciente_id", pacienteId)
    .is("ate", null);
  await supabase
    .from("atendimentos")
    .update({ status: "cancelado" })
    .eq("org_id", org.id)
    .eq("turma_id", turmaId)
    .eq("paciente_id", pacienteId)
    .gte("inicio", agora.toISOString())
    .in("status", ["agendado", "confirmado"]);
}

/** Gera as aulas do mês (só do futuro) para os alunos ativos. Repetir não duplica. */
export async function gerarAulasDoMes(
  turmaId: string,
  mes: string,
): Promise<{ ok: true; criadas: number } | { ok: false; erro: string }> {
  const org = await organizacaoPilates();
  if (!org) return { ok: false, erro: SO_PILATES };
  if (!mesValido(mes)) return { ok: false, erro: "Mês inválido." };
  const supabase = await criarClienteServidor();
  const { data } = await supabase
    .from("turmas")
    .select("id, dia_semana, hora, duracao_min, ativa, profissional_id")
    .eq("id", turmaId)
    .eq("org_id", org.id)
    .maybeSingle();
  const turma = data as { dia_semana: number; hora: string; duracao_min: number; ativa: boolean; profissional_id: string | null } | null;
  if (!turma) return { ok: false, erro: "Turma não encontrada." };
  if (!turma.ativa) return { ok: false, erro: "Turma arquivada." };

  const { data: alunos } = await supabase.from("turma_alunos").select("paciente_id").eq("turma_id", turmaId).is("ate", null);
  const agora = new Date();
  const inicios = datasDoMes(mes, turma.dia_semana)
    .map((d) => paraInstante(d, turma.hora))
    .filter((i) => i.getTime() > agora.getTime());
  const linhas = inicios.flatMap((inicio) =>
    ((alunos ?? []) as { paciente_id: string }[]).map((a) => ({
      org_id: org.id,
      turma_id: turmaId,
      paciente_id: a.paciente_id,
      tipo: "aula",
      local: "consultorio",
      status: "agendado",
      duracao_min: turma.duracao_min,
      profissional_id: turma.profissional_id,
      inicio: inicio.toISOString(),
    })),
  );
  if (linhas.length === 0) return { ok: true, criadas: 0 };

  const gravar = (l: typeof linhas) => supabase.from("atendimentos").upsert(l, OPCOES_AULAS).select("id");
  const lote = await gravar(linhas);
  if (!lote.error) return { ok: true, criadas: lote.data?.length ?? 0 };
  if (lote.error.code !== "P0001") return { ok: false, erro: ERRO_GERAL };
  // Alguma aula já está cheia (reposições): grava uma a uma e pula as que não cabem.
  let criadas = 0;
  for (const linha of linhas) {
    const um = await gravar([linha]);
    if (!um.error) criadas += um.data?.length ?? 0;
  }
  return { ok: true, criadas };
}
