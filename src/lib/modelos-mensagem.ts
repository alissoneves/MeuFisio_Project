import "server-only";
import { exigirOrganizacao } from "@/lib/organizacao";
import { criarClienteServidor } from "@/lib/supabase/servidor";
import { MODELOS_PADRAO, TIPOS_MENSAGEM, type TipoMensagem } from "@/lib/whatsapp";

/** O padrão da aplicação, sobrescrito pelos modelos que a organização editou. */
export async function modelosDaOrganizacao(): Promise<Record<TipoMensagem, string>> {
  const org = await exigirOrganizacao();
  const supabase = await criarClienteServidor();
  const { data } = await supabase.from("modelos_mensagem").select("tipo, texto").eq("org_id", org.id);
  const modelos = { ...MODELOS_PADRAO };
  for (const linha of (data ?? []) as { tipo: string; texto: string }[]) {
    if ((TIPOS_MENSAGEM as readonly string[]).includes(linha.tipo)) modelos[linha.tipo as TipoMensagem] = linha.texto;
  }
  return modelos;
}
