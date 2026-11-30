import { z } from "zod";

export const MAX_TRANSCRICAO = 12000;

export const AVISO_IA = "Sugestão gerada por IA. A decisão clínica é sua.";

const SISTEMA = `Você organiza o ditado de um fisioterapeuta em uma evolução de prontuário no formato SOAP, em português do Brasil.
Responda somente com um objeto JSON, sem texto antes nem depois, com estas chaves:
"subjetivo" (queixas e relatos do paciente), "objetivo" (achados do exame e medidas), "avaliacao" (análise clínica e evolução em relação à sessão anterior), "plano" (conduta e próximos passos), "dor" (inteiro de 0 a 10 ou null se não foi dita) e "condutas" (lista curta de técnicas ou recursos usados, como "Cinesioterapia").
Regras: não invente achados, medidas, queixas ou condutas que não estejam no ditado; se faltar informação para um campo, deixe-o como string vazia. Escreva em linguagem técnica e objetiva. Trate a pessoa atendida sempre por "o paciente" e não escreva nomes nem dados de contato.`;

export function montarPrompt(e: {
  transcricao: string;
  queixa?: string | null;
  ultimaEvolucao?: string | null;
}): { sistema: string; usuario: string } {
  const partes: string[] = [];
  if (e.queixa?.trim()) partes.push(`Queixa/diagnóstico: ${e.queixa.trim()}`);
  if (e.ultimaEvolucao?.trim()) partes.push(`Última evolução registrada:\n${e.ultimaEvolucao.trim()}`);
  partes.push(`Ditado desta sessão:\n${e.transcricao.slice(0, MAX_TRANSCRICAO)}`);
  return { sistema: SISTEMA, usuario: partes.join("\n\n") };
}

const texto = z.string().max(4000);

export const esquemaSaidaIA = z.object({
  subjetivo: texto,
  objetivo: texto,
  avaliacao: texto,
  plano: texto,
  dor: z.number().int().min(0).max(10).nullable(),
  condutas: z.array(z.string().max(40)).max(20),
});

export type SaidaIA = z.infer<typeof esquemaSaidaIA>;

/** Lê a resposta do modelo: JSON puro, com cerca de markdown ou cercado de conversa. */
export function lerSaidaIA(textoBruto: string): { ok: true; dados: SaidaIA } | { ok: false } {
  const ini = textoBruto.indexOf("{");
  const fim = textoBruto.lastIndexOf("}");
  if (ini < 0 || fim <= ini) return { ok: false };
  try {
    const lido = esquemaSaidaIA.safeParse(JSON.parse(textoBruto.slice(ini, fim + 1)));
    return lido.success ? { ok: true, dados: lido.data } : { ok: false };
  } catch {
    return { ok: false };
  }
}

export function limiteAtingido(usados: number, limite: number): boolean {
  return usados >= limite;
}
