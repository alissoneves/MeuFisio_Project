"use server";

import { redirect } from "next/navigation";
import { criarClienteServidor } from "@/lib/supabase/servidor";

export async function aceitarTermos() {
  const supabase = await criarClienteServidor();
  const { data } = await supabase.auth.getUser();
  if (!data.user) redirect("/entrar");
  await supabase
    .from("perfis")
    .update({ termos_aceitos_em: new Date().toISOString() })
    .eq("id", data.user.id);
  redirect("/");
}
