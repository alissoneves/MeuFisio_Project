import { organizacaoAtual } from "@/lib/organizacao";
import { criarClienteAdmin } from "@/lib/supabase/admin";
import { criarClienteServidor } from "@/lib/supabase/servidor";

const SEGUNDOS = 600; // 10 minutos

/** Abre o anexo por uma URL assinada de 10 minutos, só se ele for do paciente e da organização do usuário. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string; anexoId: string }> }) {
  const org = await organizacaoAtual();
  if (!org) return Response.json({ erro: "Entre na sua conta." }, { status: 401 });
  const { id: pacienteId, anexoId } = await params;

  const supabase = await criarClienteServidor();
  const { data } = await supabase
    .from("anexos")
    .select("caminho")
    .eq("id", anexoId)
    .eq("org_id", org.id)
    .eq("paciente_id", pacienteId)
    .maybeSingle();
  if (!data) return Response.json({ erro: "Anexo não encontrado." }, { status: 404 });

  const { data: assinada, error } = await criarClienteAdmin()
    .storage.from("prontuario")
    .createSignedUrl((data as { caminho: string }).caminho, SEGUNDOS);
  if (error || !assinada) return Response.json({ erro: "Não foi possível abrir o arquivo agora." }, { status: 500 });
  return new Response(null, { status: 302, headers: { location: assinada.signedUrl, "cache-control": "no-store" } });
}
