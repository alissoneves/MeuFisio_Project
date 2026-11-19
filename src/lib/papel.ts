import "server-only";
import { criarClienteServidor } from "@/lib/supabase/servidor";
import type { Papel } from "@/lib/liberacoes";

/** Usuário logado e seu papel (lido de `perfis`), ou null se não logado. */
export async function usuarioComPapel(): Promise<{ id: string; papel: Papel } | null> {
  const supabase = await criarClienteServidor();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return null;
  const { data: perfil } = await supabase.from("perfis").select("papel").eq("id", data.user.id).maybeSingle();
  const p = (perfil as { papel?: string } | null)?.papel;
  return { id: data.user.id, papel: p === "revisor" || p === "admin" ? p : "estudante" };
}

/** Garante um dos papéis; caso contrário lança "Sem permissão.". Devolve o id do usuário. */
export async function exigirPapel(...papeis: Papel[]): Promise<string> {
  const u = await usuarioComPapel();
  if (!u || !papeis.includes(u.papel)) throw new Error("Sem permissão.");
  return u.id;
}
