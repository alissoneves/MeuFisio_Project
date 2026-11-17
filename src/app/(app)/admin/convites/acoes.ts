"use server";

import { criarClienteServidor } from "@/lib/supabase/servidor";
import { criarClienteAdmin } from "@/lib/supabase/admin";
import { gerarCodigoConvite } from "@/lib/acesso";

const PAPEIS = ["estudante", "revisor", "admin"] as const;
export type Papel = (typeof PAPEIS)[number];

export type Convite = {
  codigo: string;
  email: string | null;
  usado_por: string | null;
  usado_em: string | null;
  expira_em: string;
  criado_em: string;
};

/** Garante que quem chama é admin; caso contrário lança erro de permissão. */
async function exigirAdmin(): Promise<string> {
  const supabase = await criarClienteServidor();
  const { data } = await supabase.auth.getUser();
  if (!data.user) throw new Error("Sem permissão.");
  const { data: perfil } = await supabase.from("perfis").select("papel").eq("id", data.user.id).maybeSingle();
  if (perfil?.papel !== "admin") throw new Error("Sem permissão.");
  return data.user.id;
}

function urlDoSite(): string {
  return (process.env.NEXT_PUBLIC_SITE_URL ?? process.env.SITE_URL ?? "http://localhost:3000").replace(/\/$/, "");
}

export async function criarConvite({ email, diasValidade = 14 }: { email?: string; diasValidade?: number }) {
  const adminId = await exigirAdmin();
  const dias = Number.isFinite(diasValidade) && diasValidade > 0 ? Math.min(diasValidade, 365) : 14;
  const codigo = gerarCodigoConvite();
  const { error } = await criarClienteAdmin()
    .from("convites")
    .insert({
      codigo,
      criado_por: adminId,
      email: email?.trim() || null,
      expira_em: new Date(Date.now() + dias * 24 * 60 * 60 * 1000).toISOString(),
    });
  if (error) throw new Error(error.message);
  return { codigo, link: `${urlDoSite()}/cadastrar?convite=${codigo}` };
}

export async function listarConvites(): Promise<Convite[]> {
  await exigirAdmin();
  const { data, error } = await criarClienteAdmin()
    .from("convites")
    .select("codigo, email, usado_por, usado_em, expira_em, criado_em")
    .order("criado_em", { ascending: false })
    .limit(100);
  if (error) throw new Error(error.message);
  return data ?? [];
}

export async function definirCadastroPublico(v: boolean) {
  await exigirAdmin();
  const { error } = await criarClienteAdmin()
    .from("config_app")
    .upsert({ chave: "cadastro_publico", valor: v === true });
  if (error) throw new Error(error.message);
}

export async function definirPapel(usuarioId: string, papel: Papel) {
  await exigirAdmin();
  if (!PAPEIS.includes(papel)) throw new Error("Papel inválido.");
  const { error } = await criarClienteAdmin().from("perfis").update({ papel }).eq("id", usuarioId);
  if (error) throw new Error(error.message);
}
