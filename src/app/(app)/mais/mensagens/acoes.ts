"use server";

import { exigirOrganizacao } from "@/lib/organizacao";
import type { ResultadoAcao } from "@/lib/pacientes";
import { criarClienteServidor } from "@/lib/supabase/servidor";
import { TIPOS_MENSAGEM, type TipoMensagem } from "@/lib/whatsapp";

const ehTipo = (t: unknown): t is TipoMensagem => (TIPOS_MENSAGEM as readonly unknown[]).includes(t);

export async function salvarModelo(tipo: TipoMensagem, texto: string): Promise<ResultadoAcao> {
  if (!ehTipo(tipo)) return { ok: false, erros: { _form: "Tipo de mensagem inválido." } };
  const limpo = texto.trim();
  if (limpo.length === 0) return { ok: false, erros: { texto: "O texto não pode ficar vazio." } };
  if (limpo.length > 1000) return { ok: false, erros: { texto: "Máximo de 1000 caracteres." } };

  const org = await exigirOrganizacao();
  const supabase = await criarClienteServidor();
  const { error } = await supabase
    .from("modelos_mensagem")
    .upsert({ org_id: org.id, tipo, texto: limpo }, { onConflict: "org_id,tipo" });
  if (error) return { ok: false, erros: { _form: "Não foi possível salvar. Tente novamente." } };
  return { ok: true, id: tipo };
}

/** Volta ao texto padrão: apaga o modelo da organização. */
export async function restaurarModelo(tipo: TipoMensagem): Promise<void> {
  if (!ehTipo(tipo)) return;
  const org = await exigirOrganizacao();
  const supabase = await criarClienteServidor();
  await supabase.from("modelos_mensagem").delete().eq("org_id", org.id).eq("tipo", tipo);
}
