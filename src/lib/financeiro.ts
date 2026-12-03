import { z } from "zod";
import { mesDe, semanaDe, somarDias } from "@/lib/agenda";
import { dataValida, lerValor } from "@/lib/atendimentos";

export const FORMAS = ["pix", "dinheiro", "cartao_debito", "cartao_credito", "transferencia", "convenio"] as const;
export type Forma = (typeof FORMAS)[number];

const ROTULOS_FORMA: Record<Forma, string> = {
  pix: "Pix",
  dinheiro: "Dinheiro",
  cartao_debito: "Cartão de débito",
  cartao_credito: "Cartão de crédito",
  transferencia: "Transferência",
  convenio: "Convênio",
};

export function rotuloForma(f: string): string {
  return ROTULOS_FORMA[f as Forma] ?? f;
}

export type Lancamento = {
  id: string;
  tipo: "receita" | "despesa";
  descricao: string;
  valor: number;
  vencimento: string;
  pago_em: string | null;
  forma: string | null;
  cancelado_em: string | null;
  categoria?: string | null;
  paciente?: string | null;
};

const centavos = (v: number) => Math.round(v * 100);

/** Soma em centavos inteiros, para não acumular erro de ponto flutuante. */
export function somar(valores: number[]): number {
  return valores.reduce((t, v) => t + centavos(v), 0) / 100;
}

const ativos = (l: Lancamento[]) => l.filter((x) => !x.cancelado_em);
const receitas = (l: Lancamento[]) => l.filter((x) => x.tipo === "receita");
const despesas = (l: Lancamento[]) => l.filter((x) => x.tipo === "despesa");
const pagos = (l: Lancamento[]) => l.filter((x) => x.pago_em !== null);
const abertos = (l: Lancamento[]) => l.filter((x) => x.pago_em === null);

export function resumoDoMes(l: Lancamento[], mes: string, hoje: string) {
  const a = ativos(l);
  const recebido = somar(pagos(receitas(a)).filter((x) => x.pago_em!.slice(0, 7) === mes).map((x) => x.valor));
  const gasto = somar(pagos(despesas(a)).filter((x) => x.pago_em!.slice(0, 7) === mes).map((x) => x.valor));
  const aReceber = somar(abertos(receitas(a)).filter((x) => x.vencimento.slice(0, 7) === mes).map((x) => x.valor));
  const emAtraso = somar(abertos(receitas(a)).filter((x) => x.vencimento < hoje).map((x) => x.valor));
  return { recebido, aReceber, emAtraso, despesas: gasto, resultado: somar([recebido, -gasto]) };
}

/** Semanas (segunda a domingo) que tocam o mês: o que já entrou e saiu, e o que se espera receber. */
export function fluxoSemanal(
  l: Lancamento[],
  previstos: { data: string; valor: number }[],
  mes: string,
): { inicio: string; realizado: number; previsto: number }[] {
  const { primeiro, ultimo } = mesDe(`${mes}-01`);
  const a = ativos(l);
  const semanas: { inicio: string; realizado: number; previsto: number }[] = [];
  for (let inicio = semanaDe(primeiro)[0]; inicio <= ultimo; inicio = somarDias(inicio, 7)) {
    const fim = somarDias(inicio, 6);
    const naSemana = (d: string) => d >= inicio && d <= fim;
    const entrou = somar(pagos(receitas(a)).filter((x) => naSemana(x.pago_em!)).map((x) => x.valor));
    const saiu = somar(pagos(despesas(a)).filter((x) => naSemana(x.pago_em!)).map((x) => x.valor));
    const previsto = somar([
      ...abertos(receitas(a)).filter((x) => naSemana(x.vencimento)).map((x) => x.valor),
      ...previstos.filter((p) => naSemana(p.data)).map((p) => p.valor),
    ]);
    semanas.push({ inicio, realizado: somar([entrou, -saiu]), previsto });
  }
  return semanas;
}

/** Caixa de um dia: o que foi pago nele; a abertura é o saldo pago até o dia anterior. */
export function caixaDoDia(l: Lancamento[], data: string) {
  const p = pagos(ativos(l));
  const saldo = (xs: Lancamento[]) => somar([...receitas(xs).map((x) => x.valor), ...despesas(xs).map((x) => -x.valor)]);
  const abertura = saldo(p.filter((x) => x.pago_em! < data));
  const doDia = p.filter((x) => x.pago_em === data);
  const entradas = somar(receitas(doDia).map((x) => x.valor));
  const saidas = somar(despesas(doDia).map((x) => x.valor));
  return { abertura, entradas, saidas, fechamento: somar([abertura, entradas, -saidas]), itens: doDia };
}

function somarMeses(data: string, n: number): string {
  const [a, m, d] = data.split("-").map(Number);
  const indice = m - 1 + n;
  const ano = a + Math.floor(indice / 12);
  const mes = ((indice % 12) + 12) % 12;
  const ultimoDia = new Date(Date.UTC(ano, mes + 1, 0)).getUTCDate();
  return `${ano}-${String(mes + 1).padStart(2, "0")}-${String(Math.min(d, ultimoDia)).padStart(2, "0")}`;
}

/** Divide o total em parcelas mensais; o resto de centavos vai na primeira, e a soma fecha exata. */
export function parcelar(total: number, n: number, primeiroVencimento: string): { vencimento: string; valor: number }[] {
  const cents = centavos(total);
  const base = Math.floor(cents / n);
  const resto = cents - base * n;
  return Array.from({ length: n }, (_, i) => ({
    vencimento: somarMeses(primeiroVencimento, i),
    valor: (i === 0 ? base + resto : base) / 100,
  }));
}

function celulaCsv(valor: string): string {
  const seguro = /^[=+\-@\t\r]/.test(valor) ? `'${valor}` : valor; // evita que a planilha execute como fórmula
  return /[;"\r\n]/.test(seguro) ? `"${seguro.replace(/"/g, '""')}"` : seguro;
}

export function paraCsv(l: Lancamento[]): string {
  const cabecalho = "Vencimento;Tipo;Descrição;Categoria;Paciente;Valor;Pago em;Forma;Situação";
  // Cancelados ficam de fora: quem soma a coluna Valor não pode errar o total.
  const linhas = l.filter((x) => !x.cancelado_em).map((x) =>
    [
      x.vencimento,
      x.tipo === "receita" ? "Receita" : "Despesa",
      x.descricao,
      x.categoria ?? "",
      x.paciente ?? "",
      x.valor.toFixed(2).replace(".", ","),
      x.pago_em ?? "",
      x.forma ? rotuloForma(x.forma) : "",
      x.cancelado_em ? "Cancelado" : x.pago_em ? "Pago" : "Aberto",
    ]
      .map(celulaCsv)
      .join(";"),
  );
  return "﻿" + [cabecalho, ...linhas].join("\r\n");
}

// ---- Formulários

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const texto = (v: unknown) => (typeof v === "string" && v.trim() !== "" ? v.trim() : null);
const marcado = (v: unknown) => v === "on" || v === true;

function inteiro(v: unknown): number {
  if (typeof v === "number") return v;
  return typeof v === "string" && /^\d+$/.test(v.trim()) ? Number(v) : Number.NaN;
}

const MSG_VALOR = "Informe um valor maior que zero.";
const MSG_FORMA = "Escolha a forma de pagamento.";

export function esquemaLancamento() {
  return z
    .object({
      tipo: z.enum(["receita", "despesa"], { error: "Escolha receita ou despesa." }),
      descricao: z
        .string({ error: "Informe a descrição." })
        .trim()
        .min(1, "Informe a descrição.")
        .max(120, "Descrição muito longa (máximo 120 caracteres)."),
      valor: z.unknown().transform((v, ctx) => {
        const n = typeof v === "string" ? lerValor(v) : null;
        if (n === null || n <= 0) {
          ctx.addIssue({ code: "custom", message: MSG_VALOR });
          return z.NEVER;
        }
        return n;
      }),
      vencimento: z.string({ error: "Informe o vencimento." }).trim().refine(dataValida, "Informe o vencimento."),
      categoria_id: z
        .unknown()
        .optional()
        .transform((v, ctx) => {
          const t = texto(v);
          if (t === null) return null;
          if (!UUID.test(t)) {
            ctx.addIssue({ code: "custom", message: "Escolha uma categoria da lista." });
            return z.NEVER;
          }
          return t;
        }),
      pago: z.unknown().optional().transform(marcado),
      pago_em: z.unknown().optional().transform(texto),
      forma: z
        .unknown()
        .optional()
        .transform((v) => {
          const t = texto(v);
          return t !== null && (FORMAS as readonly string[]).includes(t) ? t : null;
        }),
    })
    .transform((d, ctx) => {
      const { pago, ...resto } = d;
      if (!pago) return { ...resto, pago_em: null, forma: null };
      if (!d.pago_em || !dataValida(d.pago_em)) {
        ctx.addIssue({ code: "custom", path: ["pago_em"], message: "Informe a data do pagamento." });
      }
      if (!d.forma) ctx.addIssue({ code: "custom", path: ["forma"], message: MSG_FORMA });
      return resto;
    });
}

export type DadosLancamento = z.infer<ReturnType<typeof esquemaLancamento>>;

export function esquemaPacote() {
  return z
    .object({
      nome: z
        .string({ error: "Informe o nome do pacote." })
        .trim()
        .min(1, "Informe o nome do pacote.")
        .max(80, "Nome muito longo (máximo 80 caracteres)."),
      sessoes_total: z.unknown().transform((v, ctx) => {
        const n = inteiro(v);
        if (!Number.isInteger(n) || n < 1 || n > 200) {
          ctx.addIssue({ code: "custom", message: "De 1 a 200 sessões." });
          return z.NEVER;
        }
        return n;
      }),
      valor: z.unknown().transform((v, ctx) => {
        const n = typeof v === "string" ? lerValor(v) : null;
        if (n === null) {
          ctx.addIssue({ code: "custom", message: "Informe o valor do pacote." });
          return z.NEVER;
        }
        return n;
      }),
      parcelas: z
        .unknown()
        .optional()
        .transform((v, ctx) => {
          if (v === undefined || v === "") return 1;
          const n = inteiro(v);
          if (!Number.isInteger(n) || n < 1 || n > 12) {
            ctx.addIssue({ code: "custom", message: "De 1 a 12 parcelas." });
            return z.NEVER;
          }
          return n;
        }),
      pago: z.unknown().optional().transform(marcado),
      forma: z
        .unknown()
        .optional()
        .transform((v) => {
          const t = texto(v);
          return t !== null && (FORMAS as readonly string[]).includes(t) ? t : null;
        }),
    })
    .transform((d, ctx) => {
      if (d.pago && !d.forma) ctx.addIssue({ code: "custom", path: ["forma"], message: MSG_FORMA });
      return { ...d, forma: d.pago ? d.forma : null };
    });
}

export type DadosPacote = z.infer<ReturnType<typeof esquemaPacote>>;
