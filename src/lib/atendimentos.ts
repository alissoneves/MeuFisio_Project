import { z } from "zod";
import {
  LOCAIS,
  TIPOS,
  type LocalAtendimento,
  type StatusAtendimento,
  type TipoAtendimento,
} from "@/lib/agenda";

export type Atendimento = {
  id: string;
  paciente_id: string;
  inicio: string;
  duracao_min: number;
  tipo: TipoAtendimento;
  local: LocalAtendimento;
  endereco: string | null;
  status: StatusAtendimento;
  valor: number | null;
  observacoes: string | null;
  remarcacao_pedida_em: string | null;
  recorrencia_id: string | null;
  turma_id: string | null;
  reposicao_de: string | null;
  pacote_id: string | null;
};

export type PacienteDoAtendimento = {
  id: string;
  nome: string;
  telefone: string | null;
  logradouro: string | null;
  numero: string | null;
  bairro: string | null;
  cidade: string | null;
  uf: string | null;
};

export type AtendimentoComPaciente = Atendimento & { paciente: PacienteDoAtendimento };

export const COLUNAS_ATENDIMENTO =
  "id, paciente_id, inicio, duracao_min, tipo, local, endereco, status, valor, observacoes, remarcacao_pedida_em, recorrencia_id, turma_id, reposicao_de, pacote_id";
export const COLUNAS_COM_PACIENTE = `${COLUNAS_ATENDIMENTO}, pacientes(id, nome, telefone, logradouro, numero, bairro, cidade, uf)`;

/** Linha do banco (com `pacientes` aninhado) para o formato usado nas telas. */
export function comPaciente(linha: Record<string, unknown>): AtendimentoComPaciente {
  const { pacientes, valor, ...resto } = linha;
  return {
    ...(resto as Omit<Atendimento, "valor">),
    valor: valor == null ? null : Number(valor),
    paciente: pacientes as PacienteDoAtendimento,
  };
}

export function dataValida(v: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const [a, m, d] = v.split("-").map(Number);
  const data = new Date(Date.UTC(a, m - 1, d));
  return data.getUTCFullYear() === a && data.getUTCMonth() === m - 1 && data.getUTCDate() === d;
}

function horaValida(v: string): boolean {
  const achou = /^(\d{2}):(\d{2})$/.exec(v);
  return achou !== null && Number(achou[1]) <= 23 && Number(achou[2]) <= 59;
}

/** "120", "120,50", "1.234,50" ou "120.5". Devolve null se não for um valor válido. */
export function lerValor(texto: string): number | null {
  let t = texto.trim();
  if (!/^\d[\d.,]*$/.test(t)) return null; // só dígitos, ponto e vírgula: nada de "1e3", "0x10" ou sinal
  if (t.includes(",")) t = t.replace(/\./g, "").replace(",", ".");
  else if (/^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, ""); // "1.500" é mil e quinhentos
  const n = Number(t);
  // numeric(12,2) vai até 9.999.999.999,99
  return Number.isFinite(n) && n >= 0 && n <= 9_999_999_999.99 ? Math.round(n * 100) / 100 : null;
}

const MSG_DATA = "Informe a data.";
const MSG_HORA = "Informe a hora.";
const MSG_DURACAO = "Duração entre 5 e 480 minutos.";

const campoData = z.string({ error: MSG_DATA }).trim().refine(dataValida, MSG_DATA);
const campoHora = z.string({ error: MSG_HORA }).trim().refine(horaValida, MSG_HORA);
const textoOpcional = (max: number) =>
  z
    .string()
    .trim()
    .max(max, "Texto muito longo.")
    .nullish()
    .transform((v) => (v ? v : null));

export function esquemaAtendimento() {
  return z
    .object({
      paciente_id: z.uuid({ error: "Escolha o paciente." }),
      data: campoData,
      hora: campoHora,
      duracao_min: z.preprocess(
        (v) => (v === "" || v == null ? 50 : Number(v)),
        z.number({ error: MSG_DURACAO }).int(MSG_DURACAO).min(5, MSG_DURACAO).max(480, MSG_DURACAO),
      ),
      tipo: z.enum(TIPOS as [TipoAtendimento, ...TipoAtendimento[]], { error: "Escolha o tipo." }),
      local: z.enum(LOCAIS as [LocalAtendimento, ...LocalAtendimento[]], { error: "Escolha o local." }),
      endereco: textoOpcional(200),
      valor: z
        .string()
        .trim()
        .nullish()
        .refine((v) => !v || lerValor(v) !== null, "Valor inválido.")
        .transform((v) => (v ? lerValor(v) : null)),
      observacoes: textoOpcional(1000),
      repetir: z.boolean().default(false),
      dias: z.array(z.coerce.number().int().min(0).max(6)).default([]),
      ate: z.string().trim().nullish(),
      ignorar_conflito: z.boolean().default(false),
    })
    .superRefine((d, ctx) => {
      if (!d.repetir) return;
      if (d.dias.length === 0) ctx.addIssue({ code: "custom", path: ["dias"], message: "Marque os dias da semana." });
      if (!d.ate || !dataValida(d.ate)) {
        ctx.addIssue({ code: "custom", path: ["ate"], message: "Informe até quando repetir." });
      } else if (d.ate < d.data) {
        ctx.addIssue({ code: "custom", path: ["ate"], message: "A data final é anterior ao primeiro atendimento." });
      }
    });
}

export type DadosAtendimento = z.output<ReturnType<typeof esquemaAtendimento>>;

export function esquemaRemarcacao() {
  return z.object({ data: campoData, hora: campoHora, ignorar_conflito: z.boolean().default(false) });
}

/** Lê o FormData: `dias` vem de vários checkboxes e os checkboxes marcados chegam como "on". */
export function dadosDoFormularioAtendimento(form: FormData): Record<string, unknown> {
  const dados: Record<string, unknown> = {};
  for (const [chave, valor] of form.entries()) {
    if (typeof valor === "string" && chave !== "dias") dados[chave] = valor;
  }
  dados.dias = form.getAll("dias").filter((v): v is string => typeof v === "string");
  dados.repetir = form.get("repetir") === "on";
  dados.ignorar_conflito = form.get("ignorar_conflito") === "on";
  return dados;
}
