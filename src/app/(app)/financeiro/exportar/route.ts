import { dataValida } from "@/lib/atendimentos";
import { paraCsv } from "@/lib/financeiro";
import { organizacaoAtual } from "@/lib/organizacao";
import { lancamentosDoPeriodo } from "../acoes";

/** CSV do período (`?de=AAAA-MM-DD&ate=AAAA-MM-DD`): vencimentos ou pagamentos dentro das datas. */
export async function GET(req: Request) {
  const org = await organizacaoAtual();
  if (!org) return Response.json({ erro: "Entre na sua conta." }, { status: 401 });

  const url = new URL(req.url);
  const de = url.searchParams.get("de") ?? "";
  const ate = url.searchParams.get("ate") ?? "";
  if (!dataValida(de) || !dataValida(ate) || de > ate) {
    return Response.json({ erro: "Informe o período (de e ate, no formato AAAA-MM-DD)." }, { status: 400 });
  }

  const csv = paraCsv(await lancamentosDoPeriodo(de, ate));
  return new Response(csv, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="meufisio-financeiro-${de}_${ate}.csv"`,
      "cache-control": "no-store",
    },
  });
}
