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
  pacientes: { nome: string } | null;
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
    .select("id, org_id, paciente_id, escala_id, expira_em, respondido_em, pacientes(nome)")
    .eq("id", link.alvo_id)
    .eq("org_id", link.org_id)
    .maybeSingle();
  const q = data as unknown as Questionario | null;
  if (!q || q.respondido_em || new Date(q.expira_em).getTime() <= Date.now() || !q.pacientes) return null;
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

/** Grava a resposta do paciente: o escore é calculado aqui e só a primeira resposta vale. */
export async function responderQuestionario(token: string, respostas: Record<string, number>): Promise<"ok" | "invalido"> {
  const dados = await buscarQuestionario(token);
  if (!dados) return "invalido";
  const pontos = pontuar(dados.escala, respostas);
  if (!pontos) return "invalido";

  const admin = criarClienteAdmin();
  // Reserva o questionário: se duas respostas chegam juntas, só uma passa daqui.
  const { data: reservado, error: erroReserva } = await admin
    .from("questionarios_enviados")
    .update({ respondido_em: new Date().toISOString() })
    .eq("id", dados.questionarioId)
    .eq("org_id", dados.orgId)
    .is("respondido_em", null)
    .select("id");
  if (erroReserva || !reservado || reservado.length === 0) return "invalido";

  const { data: avaliacao, error } = await admin
    .from("avaliacoes")
    .insert({
      org_id: dados.orgId,
      paciente_id: dados.pacienteId,
      escala_id: dados.escala.id,
      respostas,
      total: pontos.total,
      maximo: pontos.maximo,
      faixa: pontos.faixa,
      origem: "paciente",
    })
    .select("id")
    .single();
  if (error || !avaliacao) {
    await admin.from("questionarios_enviados").update({ respondido_em: null }).eq("id", dados.questionarioId).eq("org_id", dados.orgId);
    return "invalido";
  }
  await admin
    .from("questionarios_enviados")
    .update({ avaliacao_id: (avaliacao as { id: string }).id })
    .eq("id", dados.questionarioId)
    .eq("org_id", dados.orgId);
  return "ok";
}
