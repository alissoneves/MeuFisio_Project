import { z } from "zod";

export const MAX_TEXTO = 4000;
const MAX_CONDUTAS = 20;
const MAX_CONDUTA = 40;
const MSG_DOR = "A dor vai de 0 a 10.";
const MSG_LONGO = `Texto muito longo (máximo ${MAX_TEXTO} caracteres).`;

/** Aceita "a, b" ou ["a", "b"]; tira vazias e repetidas (sem diferenciar maiúsculas); no máximo 20 de até 40 caracteres. */
export function normalizarCondutas(entrada: string | string[]): string[] {
  const itens = Array.isArray(entrada) ? entrada : entrada.split(",");
  const vistas = new Set<string>();
  const resultado: string[] = [];
  for (const bruto of itens) {
    const c = bruto.trim().slice(0, MAX_CONDUTA);
    if (!c || vistas.has(c.toLowerCase())) continue;
    vistas.add(c.toLowerCase());
    resultado.push(c);
    if (resultado.length === MAX_CONDUTAS) break;
  }
  return resultado;
}

const texto = z.string().trim().max(MAX_TEXTO, MSG_LONGO).default("");

const campoDor = z.unknown().optional().transform((v, ctx) => {
  if (v === undefined || v === null || v === "") return null;
  const n = typeof v === "number" ? v : typeof v === "string" && /^\d{1,2}$/.test(v.trim()) ? Number(v) : Number.NaN;
  if (!Number.isInteger(n) || n < 0 || n > 10) {
    ctx.addIssue({ code: "custom", message: MSG_DOR });
    return z.NEVER;
  }
  return n;
});

export function esquemaEvolucao() {
  return z.object({
    subjetivo: texto,
    objetivo: texto,
    avaliacao: texto,
    plano: texto,
    dor: campoDor,
    condutas: z
      .unknown()
      .optional()
      .transform((v) => normalizarCondutas(Array.isArray(v) ? v.map(String) : typeof v === "string" ? v : "")),
    origem: z.unknown().optional().transform((v): "manual" | "ia" => (v === "ia" ? "ia" : "manual")),
  });
}

export type DadosEvolucao = z.infer<ReturnType<typeof esquemaEvolucao>>;

export function esquemaAdendo() {
  return z.object({
    texto: z
      .string({ error: "Escreva o adendo." })
      .trim()
      .min(1, "Escreva o adendo.")
      .max(2000, "Texto muito longo (máximo 2000 caracteres)."),
  });
}

export function evolucaoAssinada(e: { assinada_em: string | null }): boolean {
  return e.assinada_em !== null;
}

/** Ids dos atendimentos realizados que ainda não têm evolução assinada. */
export function atendimentosSemEvolucao(
  atendimentos: { id: string; status: string }[],
  evolucoesAssinadas: Set<string>,
): string[] {
  return atendimentos.filter((a) => a.status === "realizado" && !evolucoesAssinadas.has(a.id)).map((a) => a.id);
}
