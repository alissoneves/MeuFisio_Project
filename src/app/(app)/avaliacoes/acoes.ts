"use server";

import { revalidatePath } from "next/cache";
import { ESCALAS_PACIENTE, pontuar, type LinhaAvaliacao } from "@/lib/avaliacoes";
import { obterEscala } from "@/lib/escalas-servidor";
import { gerarToken, hashToken } from "@/lib/links";
import { avancarLembrete } from "@/lib/reenvios-servidor";
import { exigirOrganizacao } from "@/lib/organizacao";
import type { ResultadoAcao } from "@/lib/pacientes";
import { criarClienteAdmin } from "@/lib/supabase/admin";
import { criarClienteServidor } from "@/lib/supabase/servidor";

const ERRO_GERAL = "Não foi possível salvar. Tente novamente.";
const COLUNAS = "id, escala_id, total, maximo, faixa, origem, criado_em";
const VALIDADE_DIAS = 7;

async function pacienteDaOrganizacao(orgId: string, pacienteId: string): Promise<boolean> {
  const supabase = await criarClienteServidor();
  const { data } = await supabase.from("pacientes").select("id").eq("id", pacienteId).eq("org_id", orgId).maybeSingle();
  return !!data;
}

/** O profissional aplica a escala: o escore é calculado aqui (nunca vem do cliente) e a gravação passa pelo servidor. */
export async function registrarAvaliacao(
  pacienteId: string,
  escalaId: string,
  respostas: Record<string, number>,
): Promise<ResultadoAcao> {
  const org = await exigirOrganizacao();
  const escala = await obterEscala(escalaId);
  if (!escala) return { ok: false, erros: { _form: "Escala não disponível." } };
  const pontos = pontuar(escala, respostas);
  if (!pontos) return { ok: false, erros: { _form: "Responda todos os itens." } };
  if (!(await pacienteDaOrganizacao(org.id, pacienteId))) return { ok: false, erros: { _form: "Paciente não encontrado." } };

  const { data, error } = await criarClienteAdmin()
    .from("avaliacoes")
    .insert({
      org_id: org.id,
      paciente_id: pacienteId,
      escala_id: escala.id,
      respostas,
      total: pontos.total,
      maximo: pontos.maximo,
      faixa: pontos.faixa,
      origem: "profissional",
    })
    .select("id")
    .single();
  if (error || !data) return { ok: false, erros: { _form: ERRO_GERAL } };
  revalidatePath("/pacientes");
  return { ok: true, id: (data as { id: string }).id };
}

/** Cria o questionário e o link `/q/<token>` (7 dias). O banco guarda só o hash do token. */
export async function criarQuestionario(
  pacienteId: string,
  escalaId: string,
): Promise<{ ok: true; caminho: string } | { ok: false; erro: string }> {
  const org = await exigirOrganizacao();
  if (!ESCALAS_PACIENTE.includes(escalaId) || !(await obterEscala(escalaId))) {
    return { ok: false, erro: "Esta escala não pode ser enviada ao paciente." };
  }
  if (!(await pacienteDaOrganizacao(org.id, pacienteId))) return { ok: false, erro: "Paciente não encontrado." };

  const supabase = await criarClienteServidor();
  const expira = new Date(Date.now() + VALIDADE_DIAS * 86_400_000).toISOString();
  const { data: q, error } = await supabase
    .from("questionarios_enviados")
    .insert({ org_id: org.id, paciente_id: pacienteId, escala_id: escalaId, expira_em: expira })
    .select("id")
    .single();
  if (error || !q) return { ok: false, erro: ERRO_GERAL };

  const token = gerarToken();
  const { error: erroLink } = await supabase.from("links_publicos").insert({
    token_hash: hashToken(token),
    org_id: org.id,
    tipo: "q",
    alvo_id: (q as { id: string }).id,
    expira_em: expira,
  });
  if (erroLink) return { ok: false, erro: ERRO_GERAL };
  // Enviar cumpre o lembrete de reenvio (se houver): a próxima data vai para hoje + intervalo.
  await avancarLembrete(supabase, org.id, pacienteId, escalaId);
  return { ok: true, caminho: `/q/${token}` };
}

export async function avaliacoesDoPaciente(pacienteId: string): Promise<LinhaAvaliacao[]> {
  const org = await exigirOrganizacao();
  const supabase = await criarClienteServidor();
  const { data } = await supabase
    .from("avaliacoes")
    .select(COLUNAS)
    .eq("org_id", org.id)
    .eq("paciente_id", pacienteId)
    .order("criado_em");
  return (data ?? []) as LinhaAvaliacao[];
}

export type RespostaRecente = { id: string; pacienteId: string; paciente: string; escala: string; total: number; antes: number | null };

/** Questionários que pacientes responderam na última semana, com o escore anterior da mesma escala. */
export async function respostasRecentes(): Promise<RespostaRecente[]> {
  const org = await exigirOrganizacao();
  const supabase = await criarClienteServidor();
  const desde = new Date(Date.now() - 7 * 86_400_000).toISOString();
  const { data } = await supabase
    .from("avaliacoes")
    .select("id, paciente_id, escala_id, total, criado_em, pacientes(nome)")
    .eq("org_id", org.id)
    .eq("origem", "paciente")
    .gte("criado_em", desde)
    .order("criado_em", { ascending: false })
    .limit(10);
  const recentes = (data ?? []) as unknown as {
    id: string;
    paciente_id: string;
    escala_id: string;
    total: number;
    criado_em: string;
    pacientes: { nome: string } | null;
  }[];
  if (recentes.length === 0) return [];

  const { data: historico } = await supabase
    .from("avaliacoes")
    .select("paciente_id, escala_id, total, criado_em")
    .eq("org_id", org.id)
    .in("paciente_id", [...new Set(recentes.map((r) => r.paciente_id))]);
  const todas = (historico ?? []) as { paciente_id: string; escala_id: string; total: number; criado_em: string }[];

  return Promise.all(
    recentes.map(async (r) => {
      const anteriores = todas
        .filter((h) => h.paciente_id === r.paciente_id && h.escala_id === r.escala_id && h.criado_em < r.criado_em)
        .sort((a, b) => b.criado_em.localeCompare(a.criado_em));
      return {
        id: r.id,
        pacienteId: r.paciente_id,
        paciente: r.pacientes?.nome ?? "Paciente",
        // Se o conteúdo das escalas não carregar, a tela Hoje continua abrindo (mostra o id da escala).
        escala: (await obterEscala(r.escala_id).catch(() => null))?.nome ?? r.escala_id,
        total: r.total,
        antes: anteriores[0]?.total ?? null,
      };
    }),
  );
}
