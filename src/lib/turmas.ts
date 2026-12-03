import { z } from "zod";
import { mesDe, paraInstante, somarDias } from "@/lib/agenda";

export const DIAS_SEMANA = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];

export function nomeDiaSemana(d: number): string {
  return DIAS_SEMANA[d] ?? "";
}

export function mesValido(s: string): boolean {
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(s);
}

/** Datas (YYYY-MM-DD) do mês `YYYY-MM` que caem no dia da semana (0 = domingo). Mês inválido: vazio. */
export function datasDoMes(mes: string, diaSemana: number): string[] {
  if (!mesValido(mes)) return [];
  const { primeiro, ultimo } = mesDe(`${mes}-01`);
  const datas: string[] = [];
  for (let d = primeiro; d <= ultimo; d = somarDias(d, 1)) {
    if (paraInstante(d, "12:00").getUTCDay() === diaSemana) datas.push(d);
  }
  return datas;
}

const MSG_CAPACIDADE = "Capacidade de 1 a 30 alunos.";
const MSG_DURACAO = "Duração entre 5 e 480 minutos.";

const inteiro = (mensagem: string, min: number, max: number) =>
  z.coerce.number({ error: mensagem }).int(mensagem).min(min, mensagem).max(max, mensagem);

export function esquemaTurma() {
  return z.object({
    nome: z.string({ error: "Informe o nome da turma." }).trim().min(1, "Informe o nome da turma.").max(60, "Nome muito longo."),
    dia_semana: inteiro("Escolha o dia da semana.", 0, 6),
    hora: z
      .string({ error: "Informe a hora." })
      .trim()
      .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Informe a hora."),
    duracao_min: z.preprocess((v) => (v === undefined || v === "" ? 50 : v), inteiro(MSG_DURACAO, 5, 480)),
    capacidade: inteiro(MSG_CAPACIDADE, 1, 30),
  });
}

export type DadosTurma = z.infer<ReturnType<typeof esquemaTurma>>;

export function vagasLivres(capacidade: number, ocupacao: number): number {
  return Math.max(0, capacidade - ocupacao);
}

export type AulaComVagas = { turma_id: string; turma_nome: string; inicio: Date; vagas: number };

/** Aulas onde o aluno pode repor: futuras, com vaga, de outra turma, da mais próxima para a mais distante. */
export function candidatasReposicao(
  aulas: AulaComVagas[],
  origem: { turma_id: string; inicio: Date },
  agora: Date,
): AulaComVagas[] {
  return aulas
    .filter((a) => a.turma_id !== origem.turma_id && a.vagas > 0 && a.inicio.getTime() > agora.getTime())
    .sort((x, y) => x.inicio.getTime() - y.inicio.getTime());
}
