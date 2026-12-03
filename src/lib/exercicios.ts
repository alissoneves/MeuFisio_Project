import { z } from "zod";
import { somarDias } from "@/lib/agenda";
import { dataValida } from "@/lib/atendimentos";

export const OBJETIVOS = ["mobilidade", "forca", "equilibrio", "respiratorio", "alongamento"] as const;
export const NIVEIS = ["iniciante", "intermediario", "avancado"] as const;

const ROTULOS_OBJETIVO: Record<(typeof OBJETIVOS)[number], string> = {
  mobilidade: "Mobilidade",
  forca: "Força",
  equilibrio: "Equilíbrio",
  respiratorio: "Respiratório",
  alongamento: "Alongamento",
};
const ROTULOS_NIVEL: Record<(typeof NIVEIS)[number], string> = {
  iniciante: "Iniciante",
  intermediario: "Intermediário",
  avancado: "Avançado",
};
export const DIAS_DA_SEMANA = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"] as const;

export const rotuloObjetivo = (o: string | null): string => (o ? (ROTULOS_OBJETIVO[o as keyof typeof ROTULOS_OBJETIVO] ?? o) : "");
export const rotuloNivel = (n: string | null): string => (n ? (ROTULOS_NIVEL[n as keyof typeof ROTULOS_NIVEL] ?? n) : "");

const ID_YOUTUBE = /^[A-Za-z0-9_-]{11}$/;

/** Extrai o ID de 11 caracteres de um ID puro ou de uma URL do YouTube; qualquer outro endereço é recusado. */
export function lerYoutube(texto: string): string | null {
  const t = texto.trim();
  if (ID_YOUTUBE.test(t)) return t;
  let url: URL;
  try {
    url = new URL(t);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  const host = url.hostname.replace(/^www\./, "").replace(/^m\./, "");
  let id: string | null = null;
  if (host === "youtu.be") id = url.pathname.split("/")[1] ?? null;
  else if (host === "youtube.com") {
    const partes = url.pathname.split("/").filter(Boolean);
    if (partes[0] === "watch") id = url.searchParams.get("v");
    else if (partes[0] === "shorts" || partes[0] === "embed") id = partes[1] ?? null;
  }
  return id && ID_YOUTUBE.test(id) ? id : null;
}

const texto = (rotulo: string, max: number) =>
  z
    .string({ error: `Informe ${rotulo}.` })
    .trim()
    .min(1, `Informe ${rotulo}.`)
    .max(max, `Muito longo (máximo ${max} caracteres).`);
const opcional = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Muito longo (máximo ${max} caracteres).`)
    .optional()
    .transform((v) => (v ? v : null));

export function esquemaExercicio() {
  return z
    .object({
      nome: texto("o nome do exercício", 80),
      regiao: texto("a região do corpo", 40),
      objetivo: z.enum(OBJETIVOS, { error: "Escolha o objetivo." }),
      nivel: z.enum(NIVEIS, { error: "Escolha o nível." }),
      instrucoes: opcional(2000),
      cuidados: opcional(1000),
      video: z.string().trim().optional(),
    })
    .transform((d, ctx) => {
      const { video, ...resto } = d;
      let youtube_id: string | null = null;
      if (video) {
        youtube_id = lerYoutube(video);
        if (!youtube_id) {
          ctx.addIssue({ code: "custom", path: ["video"], message: "Use um link ou ID de vídeo do YouTube." });
          return z.NEVER;
        }
      }
      return { ...resto, youtube_id };
    });
}
export type DadosExercicio = z.output<ReturnType<typeof esquemaExercicio>>;

const MSG_NUMERO = "use números inteiros em séries, repetições e tempo.";
const inteiroOpcional = (min: number, max: number) =>
  z
    .number({ error: MSG_NUMERO })
    .int(MSG_NUMERO)
    .min(min, MSG_NUMERO)
    .max(max, MSG_NUMERO)
    .nullish()
    .transform((v) => v ?? null);

const esquemaItem = z
  .object({
    exercicio_id: z.uuid({ error: "escolha o exercício." }),
    series: inteiroOpcional(1, 20),
    repeticoes: inteiroOpcional(1, 200),
    tempo_seg: inteiroOpcional(1, 3600),
    carga: opcional(40),
    observacao: opcional(300),
  })
  .refine((i) => i.series !== null || i.repeticoes !== null || i.tempo_seg !== null, {
    message: "informe séries, repetições ou tempo.",
  });

const esquemaProgramaBruto = z
  .object({
    nome: texto("o nome do programa", 80),
    observacoes: opcional(1000),
    inicio: z.string().refine(dataValida, "Informe a data de início."),
    fim: z
      .string()
      .refine(dataValida, "Data de término inválida.")
      .nullish()
      .transform((v) => v ?? null),
    dias_semana: z
      .array(z.number().int().min(0).max(6))
      .min(1, "Escolha ao menos um dia da semana.")
      .refine((d) => new Set(d).size === d.length, "Dia da semana repetido."),
    itens: z.array(esquemaItem).min(1, "Escolha ao menos um exercício.").max(30, "No máximo 30 exercícios."),
  })
  .refine((p) => !p.fim || p.fim >= p.inicio, { message: "O término não pode ser antes do início.", path: ["fim"] });

export type DadosPrograma = z.output<typeof esquemaProgramaBruto>;

export function lerPrograma(entrada: unknown): { ok: true; dados: DadosPrograma } | { ok: false; erros: Record<string, string> } {
  const r = esquemaProgramaBruto.safeParse(entrada);
  if (r.success) return { ok: true, dados: r.data };
  const erros: Record<string, string> = {};
  for (const i of r.error.issues) {
    // Erro de item: diz qual exercício (a linha é a segunda parte do caminho).
    if (i.path[0] === "itens" && typeof i.path[1] === "number") erros.itens ??= `Exercício ${i.path[1] + 1}: ${i.message}`;
    else erros[String(i.path[0] ?? "_form")] ??= i.message;
  }
  return { ok: false, erros };
}

type Periodo = { inicio: string; fim: string | null; dias_semana: number[] };

function diaDaSemana(data: string): number {
  return new Date(`${data}T12:00:00Z`).getUTCDay();
}

/** Dias de `de` a `ate` (inclusive) em que há exercício prescrito: dia da semana marcado e dentro do período do programa. */
export function diasPrescritos(programa: Periodo, de: string, ate: string): string[] {
  const dias: string[] = [];
  for (let d = de; d <= ate; d = somarDias(d, 1)) {
    if (d < programa.inicio || (programa.fim && d > programa.fim)) continue;
    if (programa.dias_semana.includes(diaDaSemana(d))) dias.push(d);
  }
  return dias;
}

/** Adesão = dias prescritos com registro ÷ dias prescritos. */
export function adesaoSemanal(prescritos: string[], registrosDatas: string[]): { feitos: number; prescritos: number; percentual: number | null } {
  const feitos = prescritos.filter((d) => registrosDatas.includes(d)).length;
  return { feitos, prescritos: prescritos.length, percentual: prescritos.length === 0 ? null : Math.round((feitos / prescritos.length) * 100) };
}

function diasEntre(de: string, ate: string): number {
  return Math.round((Date.parse(`${ate}T12:00:00Z`) - Date.parse(`${de}T12:00:00Z`)) / 86_400_000);
}

function media(valores: number[]): number | null {
  return valores.length === 0 ? null : valores.reduce((a, b) => a + b, 0) / valores.length;
}

export type AlertasPrograma = { semRegistro: boolean; dorSubiu: boolean; mediaAtual: number | null; mediaAnterior: number | null };

/** Sem registro há 7 dias ou mais, ou dor média dos últimos 7 dias 2 pontos acima da semana anterior. */
export function alertasDoPrograma(entrada: {
  hoje: string;
  programa: Periodo;
  registros: { data: string; dor: number | null }[];
}): AlertasPrograma {
  const { hoje, programa, registros } = entrada;
  const ultimo = registros.reduce<string | null>((a, r) => (a === null || r.data > a ? r.data : a), null);
  const referencia = ultimo ?? somarDias(programa.inicio, -1);
  // Só alerta quando há ao menos um dia prescrito que já passou (hoje não conta) depois do último registro.
  const atrasado = diasPrescritos(programa, somarDias(referencia, 1), somarDias(hoje, -1)).length > 0;
  const semRegistro = atrasado && diasEntre(referencia, hoje) >= 7;

  const inicioAtual = somarDias(hoje, -6);
  const inicioAnterior = somarDias(hoje, -13);
  const dores = (de: string, ate: string) =>
    registros.filter((r) => r.dor !== null && r.data >= de && r.data <= ate).map((r) => r.dor as number);
  const mediaAtual = media(dores(inicioAtual, hoje));
  const mediaAnterior = media(dores(inicioAnterior, somarDias(inicioAtual, -1)));
  const dorSubiu = mediaAtual !== null && mediaAnterior !== null && mediaAtual - mediaAnterior >= 2;
  return { semRegistro, dorSubiu, mediaAtual, mediaAnterior };
}

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

/** "3 séries de 10 repetições · 2 kg", "30 segundos", "3 séries de 30 segundos". */
export function descreverPrescricao(i: { series: number | null; repeticoes: number | null; tempo_seg: number | null; carga: string | null }): string {
  let base: string;
  if (i.tempo_seg !== null) {
    const tempo = plural(i.tempo_seg, "segundo", "segundos");
    base = i.series !== null ? `${plural(i.series, "série", "séries")} de ${tempo}` : tempo;
  } else if (i.series !== null && i.repeticoes !== null) {
    base = `${plural(i.series, "série", "séries")} de ${plural(i.repeticoes, "repetição", "repetições")}`;
  } else if (i.series !== null) {
    base = plural(i.series, "série", "séries");
  } else {
    base = plural(i.repeticoes ?? 0, "repetição", "repetições");
  }
  return i.carga ? `${base} · ${i.carga}` : base;
}
