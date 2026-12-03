"use server";

import { redirect } from "next/navigation";
import { dataDoInstante, horaCurta, hojeSP, limitesDoDia, paraInstante, mesDe } from "@/lib/agenda";
import { exigirOrganizacao } from "@/lib/organizacao";
import { errosPorCampo, type ResultadoAcao } from "@/lib/pacientes";
import { criarClienteServidor } from "@/lib/supabase/servidor";
import { datasDoMes, esquemaTurma, mesValido, type DadosTurma } from "@/lib/turmas";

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
    .select("capacidade, ativa, dia_semana, hora, duracao_min")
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
  // Quem volta para a turma recupera as aulas futuras que a saída cancelou, mas só as que ainda batem com o horário
  // atual da turma (as canceladas por troca de horário ou uma a uma continuam canceladas). Uma aula por vez: se uma
  // estiver cheia, as outras voltam mesmo assim.
  const t = turma as { dia_semana: number; hora: string; duracao_min: number };
  const { data: canceladas } = await supabase
    .from("atendimentos")
    .select("id, inicio, duracao_min")
    .eq("org_id", org.id)
    .eq("turma_id", turmaId)
    .eq("paciente_id", pacienteId)
    .eq("status", "cancelado")
    .gte("inicio", new Date().toISOString())
    .is("reposicao_de", null);
  for (const aula of (canceladas ?? []) as { id: string; inicio: string; duracao_min: number }[]) {
    const inicio = new Date(aula.inicio);
    const diaDaSemana = new Date(`${dataDoInstante(inicio)}T12:00:00Z`).getUTCDay();
    if (diaDaSemana !== t.dia_semana || horaCurta(inicio) !== t.hora.slice(0, 5) || aula.duracao_min !== t.duracao_min) continue;
    await supabase.from("atendimentos").update({ status: "agendado" }).eq("id", aula.id).eq("org_id", org.id).eq("status", "cancelado");
  }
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

export type TurmaResumo = DadosTurma & { id: string; ativa: boolean; alunos_ativos: number };
export type TurmaDetalhe = { turma: DadosTurma & { id: string; ativa: boolean }; alunos: { id: string; nome: string }[] };
export type AulaDaTurma = { data: string; hora: string; alunos: number };

const COLUNAS_TURMA = "id, nome, dia_semana, hora, duracao_min, capacidade, ativa";

export async function listarTurmas(incluirArquivadas = false): Promise<TurmaResumo[]> {
  const org = await organizacaoPilates();
  if (!org) return [];
  const supabase = await criarClienteServidor();
  let consulta = supabase.from("turmas").select(COLUNAS_TURMA).eq("org_id", org.id);
  if (!incluirArquivadas) consulta = consulta.eq("ativa", true);
  const { data } = await consulta.order("dia_semana").order("hora");
  const { data: vinculos } = await supabase.from("turma_alunos").select("turma_id").eq("org_id", org.id).is("ate", null);
  const contagem = new Map<string, number>();
  for (const v of (vinculos ?? []) as { turma_id: string }[]) contagem.set(v.turma_id, (contagem.get(v.turma_id) ?? 0) + 1);
  return ((data ?? []) as unknown as Omit<TurmaResumo, "alunos_ativos">[]).map((t) => ({ ...t, alunos_ativos: contagem.get(t.id) ?? 0 }));
}

export async function obterTurma(id: string): Promise<TurmaDetalhe | null> {
  const org = await organizacaoPilates();
  if (!org) return null;
  const supabase = await criarClienteServidor();
  const { data } = await supabase.from("turmas").select(COLUNAS_TURMA).eq("id", id).eq("org_id", org.id).maybeSingle();
  if (!data) return null;
  const { data: vinculos } = await supabase
    .from("turma_alunos")
    .select("paciente_id, pacientes(id, nome)")
    .eq("turma_id", id)
    .is("ate", null);
  const alunos = ((vinculos ?? []) as unknown as { pacientes: { id: string; nome: string } }[])
    .map((v) => ({ id: v.pacientes.id, nome: v.pacientes.nome }))
    .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
  return { turma: data as unknown as TurmaDetalhe["turma"], alunos };
}

/** As aulas geradas no mês (uma linha por horário), com quantos alunos vão. */
export async function aulasDaTurmaNoMes(turmaId: string, mes: string): Promise<AulaDaTurma[]> {
  const org = await organizacaoPilates();
  if (!org || !mesValido(mes)) return [];
  const { primeiro, ultimo } = mesDe(`${mes}-01`);
  const supabase = await criarClienteServidor();
  const { data } = await supabase
    .from("atendimentos")
    .select("inicio, status")
    .eq("org_id", org.id)
    .eq("turma_id", turmaId)
    .gte("inicio", limitesDoDia(primeiro).inicio.toISOString())
    .lt("inicio", limitesDoDia(ultimo).fim.toISOString())
    .order("inicio");
  const porHorario = new Map<string, number>();
  for (const a of (data ?? []) as { inicio: string; status: string }[]) {
    const chave = a.inicio.replace(/\.\d+Z$/, "Z");
    porHorario.set(chave, (porHorario.get(chave) ?? 0) + (a.status === "cancelado" ? 0 : 1));
  }
  return [...porHorario].map(([inicio, alunos]) => {
    const d = new Date(inicio);
    return { data: dataDoInstante(d), hora: horaCurta(d), alunos };
  });
}

export async function editarTurma(id: string, form: FormData): Promise<ResultadoAcao> {
  const org = await organizacaoPilates();
  if (!org) return { ok: false, erros: { _form: SO_PILATES } };
  const lido = esquemaTurma().safeParse(dadosDoFormulario(form));
  if (!lido.success) return { ok: false, erros: errosPorCampo(lido.error) };
  const supabase = await criarClienteServidor();
  const { data: atual } = await supabase
    .from("turmas")
    .select("dia_semana, hora, duracao_min")
    .eq("id", id)
    .eq("org_id", org.id)
    .maybeSingle();
  if (!atual) return { ok: false, erros: { _form: "Turma não encontrada." } };
  const { error } = await supabase.from("turmas").update(lido.data).eq("id", id).eq("org_id", org.id);
  if (error) return { ok: false, erros: { _form: ERRO_GERAL } };
  const anterior = atual as { dia_semana: number; hora: string; duracao_min: number };
  if (
    anterior.dia_semana !== lido.data.dia_semana ||
    anterior.hora !== lido.data.hora ||
    anterior.duracao_min !== lido.data.duracao_min
  ) {
    // As aulas já geradas seguiriam no horário antigo e, ao gerar de novo, cada aluno teria duas: cancela as abertas.
    await supabase
      .from("atendimentos")
      .update({ status: "cancelado" })
      .eq("org_id", org.id)
      .eq("turma_id", id)
      .gte("inicio", new Date().toISOString())
      .in("status", ["agendado", "confirmado"]);
  }
  return { ok: true, id };
}

async function marcarAtiva(id: string, ativa: boolean): Promise<void> {
  const org = await organizacaoPilates();
  if (!org) return;
  const supabase = await criarClienteServidor();
  await supabase.from("turmas").update({ ativa }).eq("id", id).eq("org_id", org.id);
}

export async function arquivarTurma(id: string): Promise<void> {
  await marcarAtiva(id, false);
}

export async function reativarTurma(id: string): Promise<void> {
  await marcarAtiva(id, true);
}
