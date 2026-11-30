import { organizacaoAtual } from "@/lib/organizacao";
import { exportarPaciente } from "./dados";

/** Baixa todos os dados do paciente em JSON (pedido do titular, LGPD). */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const org = await organizacaoAtual();
  if (!org) return Response.json({ erro: "Entre na sua conta." }, { status: 401 });
  const { id } = await params;
  const dados = await exportarPaciente(id);
  if (!dados) return Response.json({ erro: "Paciente não encontrado." }, { status: 404 });
  return new Response(JSON.stringify(dados, null, 2), {
    headers: {
      "content-type": "application/json; charset=utf-8",
      "content-disposition": `attachment; filename="meufisio-paciente-${id}.json"`,
      "cache-control": "no-store",
    },
  });
}
