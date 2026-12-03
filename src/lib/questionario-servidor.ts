import "server-only";
import type { Escala } from "@/conteudo/schema";
import { ESCALAS_PACIENTE, pontuar } from "@/lib/avaliacoes";
import { obterEscala } from "@/lib/escalas-servidor";
import { hashToken } from "@/lib/links";
import { criarClienteAdmin } from "@/lib/supabase/admin";

type Questionario = {
  id: string;
  org_id: string;
  paciente_id: string;
  escala_id: string;
  expira_em: string;
  respondido_em: string | null;
  pacientes: { nome: string; ativo: boolean } | null;
};

export type DadosQuestionario = { questionarioId: string; orgId: string; pacienteId: string; primeiroNome: string; escala: Escala };

/**
 * Lê o questionário de um link público (client admin: não há login). Devolve null para link inexistente,
 * expirado, já respondido ou de escala que o paciente não responde: a mesma resposta, sem dados.
 * O id sai do hash do token, nunca do cliente.
 */
export async function buscarQuestionario(token: string): Promise<DadosQuestionario | null> {
  const admin = criarClienteAdmin();
  const { data: link } = await admin
    .from("links_publicos")
    .select("alvo_id, org_id, expira_em")
    .eq("token_hash", hashToken(token))
    .eq("tipo", "q")
    .maybeSingle();
  if (!link || new Date(link.expira_em as string).getTime() <= Date.now()) return null;

  const { data } = await admin
    .from("questionarios_enviados")
    .select("id, org_id, paciente_id, escala_id, expira_em, respondido_em, pacientes(nome, ativo)")
    .eq("id", link.alvo_id)
    .eq("org_id", link.org_id)
    .maybeSingle();
  const q = data as unknown as Questionario | null;
  if (!q || q.respondido_em || new Date(q.expira_em).getTime() <= Date.now() || !q.pacientes || !q.pacientes.ativo) return null;
  if (!ESCALAS_PACIENTE.includes(q.escala_id)) return null;
  const escala = await obterEscala(q.escala_id);
  if (!escala) return null;
  return {
    questionarioId: q.id,
    orgId: q.org_id,
    pacienteId: q.paciente_id,
    primeiroNome: q.pacientes.nome.trim().split(/\s+/)[0] ?? "",
    escala,
  };
}

/** Grava a resposta do paciente: o escore é calculado aqui e só a primeira resposta vale (a disputa é decidida no banco). */
export async function responderQuestionario(token: string, respostas: Record<string, number>): Promise<"ok" | "invalido"> {
  const dados = await buscarQuestionario(token);
  if (!dados) return "invalido";
  const pontos = pontuar(dados.escala, respostas);
  if (!pontos) return "invalido";

  // Reserva, avaliação e vínculo numa transação só: se algo falha, o link continua valendo.
  const { data, error } = await criarClienteAdmin().rpc("responder_questionario", {
    p_questionario: dados.questionarioId,
    p_org: dados.orgId,
    p_respostas: respostas,
    p_total: pontos.total,
    p_maximo: pontos.maximo,
    p_faixa: pontos.faixa,
  });
  return error || !data ? "invalido" : "ok";
}
