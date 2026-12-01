import { z } from "zod";
import { dataDoInstante, hojeSP, mesDe, paraInstante } from "@/lib/agenda";
import { obterEscala } from "@/lib/escalas-servidor";
import { chamarClaude } from "@/lib/ia/cliente";
import { limiteAtingido } from "@/lib/ia/evolucao";
import { MAX_EVOLUCOES, limparTextoIA, montarPromptHistorico } from "@/lib/ia/historico";
import { organizacaoAtual } from "@/lib/organizacao";
import { criarClienteServidor } from "@/lib/supabase/servidor";

const LIMITE_PADRAO = 100;
const corpo = z.object({ pacienteId: z.string().uuid(), tipo: z.enum(["resumo", "plano"]) });
const erro = (mensagem: string, status: number) => Response.json({ erro: mensagem }, { status });

/**
 * Resume o histórico ou sugere objetivos e plano. Só sugere: nada é gravado além do registro de uso.
 * Os dados vêm do banco da organização, nunca do corpo do pedido, e o prompt não leva nome nem contato.
 */
export async function POST(req: Request) {
  const org = await organizacaoAtual();
  if (!org) return erro("Entre na sua conta para usar a IA.", 401);

  const lido = corpo.safeParse(await req.json().catch(() => null));
  if (!lido.success) return erro("Pedido inválido.", 400);
  const { pacienteId, tipo } = lido.data;

  const supabase = await criarClienteServidor();
  const { data: paciente } = await supabase
    .from("pacientes")
    .select("id, queixa_principal, diagnostico_clinico")
    .eq("id", pacienteId)
    .eq("org_id", org.id)
    .maybeSingle();
  if (!paciente) return erro("Paciente não encontrado.", 404);

  if (!process.env.ANTHROPIC_API_KEY) return erro("A IA não está configurada.", 503);

  const { data: config } = await supabase.from("config_app").select("valor").eq("chave", "ia_limite_mensal").maybeSingle();
  const limite = typeof config?.valor === "number" ? config.valor : LIMITE_PADRAO;
  const desdeMes = paraInstante(mesDe(hojeSP(new Date())).primeiro, "00:00").toISOString();
  const { count } = await supabase
    .from("uso_ia")
    .select("id", { count: "exact", head: true })
    .eq("org_id", org.id)
    .gte("criado_em", desdeMes);
  if (limiteAtingido(count ?? 0, limite)) return erro("Limite mensal de IA atingido.", 429);

  const { data: evolucoes } = await supabase
    .from("evolucoes")
    .select("subjetivo, objetivo, avaliacao, plano, dor, assinada_em")
    .eq("org_id", org.id)
    .eq("paciente_id", pacienteId)
    .not("assinada_em", "is", null)
    .order("assinada_em", { ascending: false })
    .limit(MAX_EVOLUCOES);
  const { data: avaliacoes } = await supabase
    .from("avaliacoes")
    .select("escala_id, total, maximo, criado_em")
    .eq("org_id", org.id)
    .eq("paciente_id", pacienteId)
    .order("criado_em", { ascending: false })
    .limit(20);

  const p = paciente as { queixa_principal: string | null; diagnostico_clinico: string | null };
  const queixa = [p.queixa_principal, p.diagnostico_clinico].filter(Boolean).join(" | ") || null;
  const linhasEvo = (evolucoes ?? []) as {
    subjetivo: string;
    objetivo: string;
    avaliacao: string;
    plano: string;
    dor: number | null;
    assinada_em: string;
  }[];
  const linhasAval = (avaliacoes ?? []) as { escala_id: string; total: number; maximo: number; criado_em: string }[];
  if (!queixa && linhasEvo.length === 0 && linhasAval.length === 0) {
    return erro("Ainda não há dados suficientes: registre uma evolução ou uma avaliação primeiro.", 422);
  }

  // Se o conteúdo das escalas não carregar, o pedido segue com o id da escala.
  const nomes = new Map<string, string>();
  for (const id of new Set(linhasAval.map((a) => a.escala_id))) {
    nomes.set(id, (await obterEscala(id).catch(() => null))?.nome ?? id);
  }
  const prompt = montarPromptHistorico(tipo, {
    queixa,
    evolucoes: linhasEvo.map((e) => ({ ...e, data: dataDoInstante(new Date(e.assinada_em)) })),
    avaliacoes: linhasAval.map((a) => ({
      escala: nomes.get(a.escala_id) ?? a.escala_id,
      total: a.total,
      maximo: a.maximo,
      data: dataDoInstante(new Date(a.criado_em)),
    })),
  });

  let resposta: Awaited<ReturnType<typeof chamarClaude>>;
  try {
    resposta = await chamarClaude(prompt);
  } catch {
    return erro("Não foi possível consultar a IA agora. Tente de novo.", 502);
  }

  // A chamada foi feita e custou, mesmo que o texto não sirva: conta na cota.
  await supabase.from("uso_ia").insert({ org_id: org.id, tipo, tokens_entrada: resposta.tokensEntrada, tokens_saida: resposta.tokensSaida });

  const texto = limparTextoIA(resposta.texto);
  if (!texto) return erro("A IA não devolveu um texto utilizável. Tente de novo.", 502);
  return Response.json({ texto });
}
