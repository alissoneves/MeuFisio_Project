import { gerarPdfRelatorio } from "@/lib/pdf/Relatorio";
import { organizacaoAtual } from "@/lib/organizacao";
import { lerPedidoRelatorio } from "@/lib/relatorio";
import { reunirRelatorio } from "../dados";

export const runtime = "nodejs";

function nomeDeArquivo(nome: string): string {
  const base = nome
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^A-Za-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .toLowerCase();
  return base || "paciente";
}

/** Gera o PDF do relatório de evolução a partir do formulário (POST: os textos livres não cabem na URL). */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const org = await organizacaoAtual();
  if (!org) return Response.json({ erro: "Entre na sua conta." }, { status: 401 });
  const { id } = await params;

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return Response.json({ erro: "Pedido inválido." }, { status: 400 });
  }
  const texto = (c: string) => String(form.get(c) ?? "");
  const pedido = lerPedidoRelatorio({
    de: texto("de"),
    ate: texto("ate"),
    secoes: form.getAll("secoes").map(String),
    resumo: texto("resumo"),
    proximos: texto("proximos"),
  });
  if (!pedido.ok) return Response.json({ erro: pedido.erro }, { status: 400 });

  const relatorio = await reunirRelatorio(id, pedido.dados);
  if (!relatorio) return Response.json({ erro: "Paciente não encontrado." }, { status: 404 });

  const pdf = await gerarPdfRelatorio(relatorio);
  return new Response(new Uint8Array(pdf), {
    headers: {
      "content-type": "application/pdf",
      "content-disposition": `attachment; filename="relatorio-${nomeDeArquivo(relatorio.paciente.nome)}-${pedido.dados.de}_${pedido.dados.ate}.pdf"`,
      "cache-control": "no-store",
    },
  });
}
