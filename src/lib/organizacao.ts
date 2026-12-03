import { cache } from "react";
import "server-only";
import { criarClienteServidor } from "@/lib/supabase/servidor";
import { ehSegmento, type Segmento } from "@/lib/segmento";

export type Organizacao = {
  id: string;
  nome: string;
  segmento: Segmento;
  crefito: string | null;
  telefone: string | null;
  cidade: string | null;
};

type LinhaOrg = Omit<Organizacao, "segmento"> & { segmento: string };

/**
 * Organização do usuário logado (a primeira em que ele é membro), ou null.
 * Dentro de uma mesma requisição roda uma vez só (React `cache`): antes, cada consulta da página repetia
 * a ida ao Supabase Auth e ao banco, e a tela Hoje fazia isso mais de nove vezes.
 */
export const organizacaoAtual = cache(async (): Promise<Organizacao | null> => {
  const supabase = await criarClienteServidor();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return null;
  const { data } = await supabase
    .from("membros")
    .select("organizacoes(id, nome, segmento, crefito, telefone, cidade)")
    .eq("user_id", auth.user.id)
    .order("criado_em")
    .limit(1)
    .maybeSingle();
  const org = (data as { organizacoes: LinhaOrg | null } | null)?.organizacoes;
  if (!org || !ehSegmento(org.segmento)) return null;
  return { ...org, segmento: org.segmento };
});

export async function exigirOrganizacao(): Promise<Organizacao> {
  const org = await organizacaoAtual();
  if (!org) throw new Error("Sem organização.");
  return org;
}
