import "server-only";
import type { StatusAtendimento } from "@/lib/agenda";
import { expiraConfirmacao, gerarToken, hashToken } from "@/lib/links";
import { exigirOrganizacao } from "@/lib/organizacao";
import { ehSegmento, type Segmento } from "@/lib/segmento";
import { criarClienteAdmin } from "@/lib/supabase/admin";
import { criarClienteServidor } from "@/lib/supabase/servidor";

/** Cria um link de confirmação para o atendimento e devolve o caminho `/c/<token>`. */
export async function criarLinkConfirmacao(atendimentoId: string): Promise<string> {
  const org = await exigirOrganizacao();
  const supabase = await criarClienteServidor();
  const { data } = await supabase
    .from("atendimentos")
    .select("id, org_id, status, inicio, duracao_min")
    .eq("id", atendimentoId)
    .eq("org_id", org.id)
    .maybeSingle();
  if (!data) throw new Error("Atendimento não encontrado.");
  if (data.status !== "agendado" && data.status !== "confirmado") {
    throw new Error("Atendimento não aceita confirmação.");
  }
  const token = gerarToken();
  const { error } = await supabase.from("links_publicos").insert({
    token_hash: hashToken(token),
    org_id: org.id,
    tipo: "c",
    alvo_id: data.id,
    expira_em: expiraConfirmacao(new Date(data.inicio), data.duracao_min).toISOString(),
  });
  if (error) throw new Error("Não foi possível gerar o link.");
  return `/c/${token}`;
}

export type DadosConfirmacao = {
  atendimentoId: string;
  orgId: string;
  primeiroNome: string;
  inicio: Date;
  duracaoMin: number;
  status: StatusAtendimento;
  profissional: string;
  segmento: Segmento;
};

/**
 * Lê o atendimento de um link público (client admin: a página não tem login).
 * Devolve null para token inexistente, link expirado ou atendimento que não aceita mais confirmação.
 * Quem chama nunca recebe ids vindos do cliente: o id sai do hash do token.
 */
export async function buscarPorToken(token: string): Promise<DadosConfirmacao | null> {
  const admin = criarClienteAdmin();
  const { data: link } = await admin
    .from("links_publicos")
    .select("alvo_id, org_id, expira_em")
    .eq("token_hash", hashToken(token))
    .eq("tipo", "c")
    .maybeSingle();
  if (!link || new Date(link.expira_em).getTime() <= Date.now()) return null;

  const { data: a } = await admin
    .from("atendimentos")
    .select("id, org_id, status, inicio, duracao_min, profissional_id, pacientes(nome, ativo), organizacoes(nome, segmento)")
    .eq("id", link.alvo_id)
    .eq("org_id", link.org_id)
    .maybeSingle();
  if (!a || (a.status !== "agendado" && a.status !== "confirmado")) return null;

  const paciente = a.pacientes as unknown as { nome: string; ativo: boolean } | null;
  const org = a.organizacoes as unknown as { nome: string; segmento: string } | null;
  // Paciente arquivado (ex.: pedido de LGPD): o link antigo não mostra nem altera mais nada.
  if (!paciente || !paciente.ativo || !org || !ehSegmento(org.segmento)) return null;

  const { data: perfil } = a.profissional_id
    ? await admin.from("perfis").select("nome_exibicao").eq("id", a.profissional_id).maybeSingle()
    : { data: null };

  return {
    atendimentoId: a.id,
    orgId: a.org_id,
    primeiroNome: paciente.nome.trim().split(/\s+/)[0] ?? "",
    inicio: new Date(a.inicio),
    duracaoMin: a.duracao_min,
    status: a.status as StatusAtendimento,
    profissional: (perfil?.nome_exibicao as string | null | undefined)?.trim() || org.nome,
    segmento: org.segmento,
  };
}
