import { z } from "zod";
import { hojeSP, mesDe, paraInstante } from "@/lib/agenda";
import { anotarTokens, reservarUso } from "@/lib/ia/cota";
import { chamarClaude } from "@/lib/ia/cliente";
import { MAX_TRANSCRICAO, lerSaidaIA, montarPrompt } from "@/lib/ia/evolucao";
import { organizacaoAtual } from "@/lib/organizacao";
import { criarClienteServidor } from "@/lib/supabase/servidor";

const LIMITE_PADRAO = 100;

const corpo = z.object({
  transcricao: z.string().trim().min(1).max(MAX_TRANSCRICAO),
  atendimentoId: z.string().uuid(),
});

const erro = (mensagem: string, status: number) => Response.json({ erro: mensagem }, { status });

/**
 * Organiza o ditado em SOAP. Só sugere: nada é gravado aqui além do registro de uso.
 * A queixa e a última evolução vêm do banco da organização, nunca do corpo do pedido,
 * e o prompt não leva nome nem dados de contato do paciente.
 */
export async function POST(req: Request) {
  const org = await organizacaoAtual();
  if (!org) return erro("Entre na sua conta para usar a IA.", 401);

  const lido = corpo.safeParse(await req.json().catch(() => null));
  if (!lido.success) return erro("Informe o texto do ditado (até 12.000 caracteres).", 400);
  const { transcricao, atendimentoId } = lido.data;

  const supabase = await criarClienteServidor();
  const { data: atendimento } = await supabase
    .from("atendimentos")
    .select("id, paciente_id, pacientes(queixa_principal, diagnostico_clinico)")
    .eq("id", atendimentoId)
    .eq("org_id", org.id)
    .maybeSingle();
  if (!atendimento) return erro("Atendimento não encontrado.", 404);

  if (!process.env.ANTHROPIC_API_KEY) return erro("A IA não está configurada. Preencha à mão.", 503);

  const { data: config } = await supabase.from("config_app").select("valor").eq("chave", "ia_limite_mensal").maybeSingle();
  const limite = typeof config?.valor === "number" ? config.valor : LIMITE_PADRAO;
  const desdeMes = paraInstante(mesDe(hojeSP(new Date())).primeiro, "00:00");

  const { paciente_id, pacientes } = atendimento as unknown as {
    paciente_id: string;
    pacientes: { queixa_principal: string | null; diagnostico_clinico: string | null } | null;
  };
  const { data: ultimas } = await supabase
    .from("evolucoes")
    .select("subjetivo, objetivo, avaliacao, plano")
    .eq("org_id", org.id)
    .eq("paciente_id", paciente_id)
    .not("assinada_em", "is", null)
    .order("assinada_em", { ascending: false })
    .limit(1);
  const ultima = (ultimas as { subjetivo: string; objetivo: string; avaliacao: string; plano: string }[] | null)?.[0];

  const prompt = montarPrompt({
    transcricao,
    queixa: [pacientes?.queixa_principal, pacientes?.diagnostico_clinico].filter(Boolean).join(" | ") || null,
    ultimaEvolucao: ultima
      ? `S: ${ultima.subjetivo}\nO: ${ultima.objetivo}\nA: ${ultima.avaliacao}\nP: ${ultima.plano}`
      : null,
  });

  // A vaga é reservada antes da chamada (conta mesmo que a chamada ou a saída falhem: o pedido pode ter custado).
  const reserva = await reservarUso(supabase, org.id, "evolucao", limite, desdeMes);
  if (!reserva.ok) {
    return reserva.motivo === "limite"
      ? erro("Limite mensal de IA atingido.", 429)
      : erro("Não foi possível consultar a IA agora. Seu ditado foi mantido.", 503);
  }

  let resposta: Awaited<ReturnType<typeof chamarClaude>>;
  try {
    resposta = await chamarClaude(prompt);
  } catch {
    return erro("Não foi possível consultar a IA agora. Seu ditado foi mantido.", 502);
  }
  await anotarTokens(supabase, reserva.id, resposta.tokensEntrada, resposta.tokensSaida);

  const saida = lerSaidaIA(resposta.texto);
  if (!saida.ok) return erro("A IA não devolveu um texto utilizável. Seu ditado foi mantido.", 502);
  return Response.json({ sugestao: saida.dados });
}
