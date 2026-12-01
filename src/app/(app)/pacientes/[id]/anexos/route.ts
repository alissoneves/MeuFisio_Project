import { randomUUID } from "node:crypto";
import { MAX_BYTES, caminhoDoAnexo, validarArquivo } from "@/lib/anexos";
import { organizacaoAtual } from "@/lib/organizacao";
import { criarClienteAdmin } from "@/lib/supabase/admin";
import { criarClienteServidor } from "@/lib/supabase/servidor";
import { obterPaciente } from "../../acoes";

const BUCKET = "prontuario";
const erro = (mensagem: string, status: number) => Response.json({ erro: mensagem }, { status });

/**
 * Anexa foto ou PDF ao paciente. Route handler (e não server action) porque o arquivo passa de 1 MB.
 * Confere organização e paciente, confere o conteúdo pelos primeiros bytes e só então sobe e registra.
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const org = await organizacaoAtual();
  if (!org) return erro("Entre na sua conta.", 401);
  const { id: pacienteId } = await params;
  const paciente = await obterPaciente(pacienteId);
  if (!paciente) return erro("Paciente não encontrado.", 404);

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return erro("Pedido inválido.", 400);
  }
  const arquivo = form.get("arquivo");
  if (!(arquivo instanceof File)) return erro("Escolha um arquivo.", 400);
  if (arquivo.size > MAX_BYTES) return erro("O arquivo passa de 10 MB.", 400);

  const bytes = new Uint8Array(await arquivo.arrayBuffer());
  const valido = validarArquivo({ nome: arquivo.name, tipo: arquivo.type, bytes });
  if (!valido.ok) return erro(valido.erro, 400);

  const id = randomUUID();
  const caminho = caminhoDoAnexo(org.id, pacienteId, id, arquivo.name);
  const admin = criarClienteAdmin();
  const { error: erroUpload } = await admin.storage.from(BUCKET).upload(caminho, bytes, { contentType: valido.tipo, upsert: false });
  if (erroUpload) return erro("Não foi possível guardar o arquivo. Tente de novo.", 500);

  const { data: auth } = await (await criarClienteServidor()).auth.getUser();
  const { error: erroTabela } = await admin.from("anexos").insert({
    id,
    org_id: org.id,
    paciente_id: pacienteId,
    nome: arquivo.name.split(/[\\/]/).pop()!.slice(0, 120) || "arquivo",
    tipo: valido.tipo,
    tamanho: bytes.length,
    caminho,
    criado_por: auth.user?.id ?? null,
  });
  if (erroTabela) {
    // Sem linha na tabela o arquivo ficaria órfão: desfaz.
    await admin.storage.from(BUCKET).remove([caminho]);
    return erro("Não foi possível registrar o arquivo. Tente de novo.", 500);
  }
  return Response.json({ id }, { status: 201 });
}
