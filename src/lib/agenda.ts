import { capitalizar, rotulos, type Segmento } from "@/lib/segmento";

export type StatusAtendimento = "agendado" | "confirmado" | "realizado" | "faltou" | "cancelado";
export type TipoAtendimento = "avaliacao" | "sessao" | "retorno" | "aula";
export type LocalAtendimento = "consultorio" | "domicilio" | "online";

export const STATUS: readonly StatusAtendimento[] = ["agendado", "confirmado", "realizado", "faltou", "cancelado"];
export const TIPOS: readonly TipoAtendimento[] = ["avaliacao", "sessao", "retorno", "aula"];
export const LOCAIS: readonly LocalAtendimento[] = ["consultorio", "domicilio", "online"];

export function ehStatus(v: unknown): v is StatusAtendimento {
  return typeof v === "string" && (STATUS as readonly string[]).includes(v);
}

const ROTULO_STATUS: Record<StatusAtendimento, string> = {
  agendado: "Agendado",
  confirmado: "Confirmado",
  realizado: "Realizado",
  faltou: "Faltou",
  cancelado: "Cancelado",
};

export function rotuloStatus(s: StatusAtendimento): string {
  return ROTULO_STATUS[s];
}

export function rotuloTipo(t: TipoAtendimento, segmento: Segmento): string {
  if (t === "avaliacao") return "Avaliação";
  if (t === "retorno") return "Retorno";
  if (t === "aula") return "Aula";
  return capitalizar(rotulos(segmento).unidade.singular);
}

export function rotuloLocal(l: LocalAtendimento, segmento: Segmento): string {
  if (l === "domicilio") return "No domicílio";
  if (l === "online") return "Online";
  return segmento === "pilates" ? "No estúdio" : "No consultório";
}

/** Brasil sem horário de verão: São Paulo é sempre UTC-3. */
const DESLOCAMENTO = "-03:00";
const FUSO = "America/Sao_Paulo";

/** Data (YYYY-MM-DD) do instante, em São Paulo. */
export function dataDoInstante(d: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: FUSO, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
}

export function hojeSP(agora: Date): string {
  return dataDoInstante(agora);
}

/** Hora (HH:MM) do instante, em São Paulo. */
export function horaCurta(d: Date): string {
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: FUSO,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(d);
}

/** Interpreta data e hora como horário de São Paulo. */
export function paraInstante(data: string, hora: string): Date {
  return new Date(`${data}T${hora}:00${DESLOCAMENTO}`);
}

export function somarDias(data: string, n: number): string {
  const [a, m, d] = data.split("-").map(Number);
  return new Date(Date.UTC(a, m - 1, d + n)).toISOString().slice(0, 10);
}

/** Dia da semana de uma data YYYY-MM-DD: 0 = domingo a 6 = sábado. */
function diaDaSemana(data: string): number {
  return new Date(`${data}T00:00:00Z`).getUTCDay();
}

export function limitesDoDia(data: string): { inicio: Date; fim: Date } {
  return { inicio: paraInstante(data, "00:00"), fim: paraInstante(somarDias(data, 1), "00:00") };
}

/** As 7 datas da semana que contém `data`, de segunda a domingo. */
export function semanaDe(data: string): string[] {
  const segunda = somarDias(data, -((diaDaSemana(data) + 6) % 7));
  return Array.from({ length: 7 }, (_, i) => somarDias(segunda, i));
}

export function mesDe(data: string): { primeiro: string; ultimo: string } {
  const [a, m] = data.split("-").map(Number);
  const ultimoDia = new Date(Date.UTC(a, m, 0)).getUTCDate();
  const mm = String(m).padStart(2, "0");
  return { primeiro: `${a}-${mm}-01`, ultimo: `${a}-${mm}-${String(ultimoDia).padStart(2, "0")}` };
}

export type Janela = { inicio: Date; duracaoMin: number };

const fim = (j: Janela) => j.inicio.getTime() + j.duracaoMin * 60_000;

/** Ids dos atendimentos que se sobrepõem a `novo`. Cancelados não contam e atendimentos colados não conflitam. */
export function conflitosCom(novo: Janela, existentes: (Janela & { id: string; status: StatusAtendimento })[]): string[] {
  return existentes
    .filter((e) => e.status !== "cancelado" && novo.inicio.getTime() < fim(e) && e.inicio.getTime() < fim(novo))
    .map((e) => e.id);
}

/**
 * Datas de uma série semanal: do dia de `primeiro` até `ate`, nos dias da semana marcados
 * (0 = domingo a 6 = sábado, em São Paulo), sempre na hora de `primeiro`.
 */
export function gerarOcorrencias(
  primeiro: Date,
  diasSemana: number[],
  ate: string,
  limite = 60,
): { datas: Date[]; truncado: boolean } {
  const datas: Date[] = [];
  if (diasSemana.length === 0) return { datas, truncado: false };
  const hora = horaCurta(primeiro);
  let dia = dataDoInstante(primeiro);
  for (let i = 0; i < 3660 && dia <= ate; i++, dia = somarDias(dia, 1)) {
    if (!diasSemana.includes(diaDaSemana(dia))) continue;
    if (datas.length === limite) return { datas, truncado: true };
    datas.push(paraInstante(dia, hora));
  }
  return { datas, truncado: false };
}

export function podeMudarStatus(de: StatusAtendimento, para: StatusAtendimento): boolean {
  if (de === para) return false;
  if (de === "agendado" || de === "confirmado") return true;
  if (de === "faltou" || de === "cancelado") return para === "agendado";
  return false; // realizado é final
}

/** "Novembro de 2026" a partir de uma data YYYY-MM-DD. */
export function nomeDoMes(data: string): string {
  const texto = new Intl.DateTimeFormat("pt-BR", { timeZone: "UTC", month: "long", year: "numeric" }).format(
    new Date(`${data}T12:00:00Z`),
  );
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

export type EstadoParada = "feita" | "faltou" | "cancelada" | "pendente" | "proxima" | "futura";

/**
 * Estado de cada parada do dia, na ordem recebida. A "próxima" é a primeira agendada/confirmada que
 * ainda não terminou; uma agendada que já terminou sem ser marcada fica "pendente".
 */
export function estadoDasParadas(
  paradas: { status: StatusAtendimento; inicio: Date; duracaoMin: number }[],
  agora: Date,
): EstadoParada[] {
  let achouProxima = false;
  return paradas.map((p) => {
    if (p.status === "realizado") return "feita";
    if (p.status === "faltou") return "faltou";
    if (p.status === "cancelado") return "cancelada";
    if (p.inicio.getTime() + p.duracaoMin * 60_000 <= agora.getTime()) return "pendente";
    if (achouProxima) return "futura";
    achouProxima = true;
    return "proxima";
  });
}
