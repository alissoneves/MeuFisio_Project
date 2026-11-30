import { z } from "zod";
import { rotulos, type Segmento } from "@/lib/segmento";

/** Resultado de uma server action de formulário: id criado ou erros por campo (`_form` = erro geral). */
export type ResultadoAcao = { ok: true; id: string } | { ok: false; erros: Record<string, string> };

export const MSG_TELEFONE = "Telefone com DDD, ex.: (11) 98765-4321.";

/**
 * Telefone brasileiro para o formato do WhatsApp: "55" + DDD + número.
 * Aceita máscara, "+55" e o zero de tronco ("011"). Devolve null se não for um número válido.
 */
export function normalizarTelefoneBR(entrada: string): string | null {
  let d = entrada.replace(/\D/g, "");
  if ((d.length === 12 || d.length === 13) && d.startsWith("55")) d = d.slice(2);
  if ((d.length === 11 || d.length === 12) && d.startsWith("0")) d = d.slice(1);
  if (d.length !== 10 && d.length !== 11) return null;
  const ddd = Number(d.slice(0, 2));
  if (ddd < 11 || d[1] === "0") return null;
  // Celular (11 dígitos) começa com 9; fixo (10 dígitos) começa de 2 a 9.
  if (d.length === 11 ? d[2] !== "9" : !/[2-9]/.test(d[2])) return null;
  return `55${d}`;
}

const opcional = (max = 500) =>
  z
    .string()
    .trim()
    .max(max, "Texto muito longo.")
    .nullish()
    .transform((v) => (v ? v : null));

function dataPassada(v: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const [a, m, d] = v.split("-").map(Number);
  const data = new Date(Date.UTC(a, m - 1, d));
  if (data.getUTCFullYear() !== a || data.getUTCMonth() !== m - 1 || data.getUTCDate() !== d) return false;
  return v <= new Date().toISOString().slice(0, 10);
}

function campoEndereco(obrigatorio: boolean, mensagem: string): z.ZodType<string | null, unknown> {
  return obrigatorio ? z.string({ error: mensagem }).trim().min(1, mensagem).max(200, "Texto muito longo.") : opcional(200);
}

/** Esquema do formulário de paciente. O endereço é obrigatório só no atendimento domiciliar. */
export function esquemaPaciente(segmento: Segmento) {
  const exigeEndereco = rotulos(segmento).enderecoObrigatorio;
  return z.object({
    nome: z.string({ error: "Informe o nome." }).trim().min(2, "Informe o nome.").max(160, "Nome muito longo."),
    nascimento: z
      .string()
      .trim()
      .nullish()
      .refine((v) => !v || dataPassada(v), "Data de nascimento inválida.")
      .transform((v) => (v ? v : null)),
    cpf: z
      .string()
      .nullish()
      .transform((v) => (v ? v.replace(/\D/g, "") : null))
      .refine((v) => v === null || v.length === 11, "CPF com 11 números."),
    telefone: z
      .string()
      .trim()
      .nullish()
      .refine((v) => !v || normalizarTelefoneBR(v) !== null, MSG_TELEFONE)
      .transform((v) => (v ? normalizarTelefoneBR(v) : null)),
    email: opcional(160).refine((v) => v === null || /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v), "E-mail inválido."),
    cep: opcional(9),
    logradouro: campoEndereco(exigeEndereco, "Endereço é obrigatório para atendimento domiciliar."),
    numero: campoEndereco(exigeEndereco, "Informe o número."),
    complemento: opcional(200),
    bairro: campoEndereco(exigeEndereco, "Informe o bairro."),
    cidade: campoEndereco(exigeEndereco, "Informe a cidade."),
    uf: z
      .string()
      .trim()
      .nullish()
      .transform((v) => (v ? v.toUpperCase() : null))
      .refine((v) => v === null || /^[A-Z]{2}$/.test(v), "UF com 2 letras, ex.: SP."),
    referencia: opcional(200),
    contato_emergencia_nome: opcional(160),
    contato_emergencia_telefone: opcional(40),
    convenio: opcional(160),
    queixa_principal: opcional(1000),
    diagnostico_clinico: opcional(1000),
    observacoes: opcional(2000),
    consentimento: z.literal(true, { error: "Registre o consentimento do paciente." }),
  });
}

export type DadosPaciente = z.output<ReturnType<typeof esquemaPaciente>>;

export type ResumoPaciente = {
  id: string;
  nome: string;
  telefone: string | null;
  bairro: string | null;
  ativo: boolean;
};

export type Paciente = Omit<DadosPaciente, "consentimento"> & {
  id: string;
  consentimento_em: string;
  ativo: boolean;
  criado_em: string;
};

/** Primeira mensagem de erro de cada campo; erros sem campo vão em `_form`. */
export function errosPorCampo(erro: z.ZodError): Record<string, string> {
  const erros: Record<string, string> = {};
  for (const issue of erro.issues) {
    const campo = String(issue.path[0] ?? "_form");
    if (!(campo in erros)) erros[campo] = issue.message;
  }
  return erros;
}

/** Lê o FormData do formulário de paciente: o checkbox marcado chega como "on". */
export function dadosDoFormulario(form: FormData): Record<string, unknown> {
  const dados: Record<string, unknown> = {};
  for (const [chave, valor] of form.entries()) {
    if (typeof valor === "string") dados[chave] = valor;
  }
  dados.consentimento = form.get("consentimento") === "on";
  return dados;
}

/** "5511987654321" vira "(11) 98765-4321". Fora do padrão, devolve a entrada; sem valor, vazio. */
export function formatarTelefone(telefone: string | null): string {
  if (!telefone) return "";
  const d = telefone.startsWith("55") && telefone.length >= 12 ? telefone.slice(2) : telefone;
  if (d.length === 11) return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
  if (d.length === 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return telefone;
}

export function urlWhatsApp(telefone: string): string {
  return `https://wa.me/${telefone}`;
}

type Endereco = {
  logradouro: string | null;
  numero: string | null;
  bairro: string | null;
  cidade: string | null;
  uf: string | null;
};

/** Endereço em uma linha para rota e exibição; null se não houver logradouro. */
export function enderecoCompleto(p: Endereco): string | null {
  if (!p.logradouro) return null;
  const cidadeUf = [p.cidade, p.uf].filter(Boolean).join(" - ");
  return [p.logradouro, p.numero, p.bairro, cidadeUf].filter(Boolean).join(", ");
}

export function urlRota(endereco: string): string {
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(endereco)}`;
}

/** Primeira e última inicial do nome, em maiúsculas. */
export function iniciais(nome: string): string {
  const palavras = nome.trim().split(/\s+/).filter(Boolean);
  if (palavras.length === 0) return "";
  const primeira = palavras[0][0];
  const ultima = palavras.length > 1 ? palavras[palavras.length - 1][0] : "";
  return (primeira + ultima).toUpperCase();
}
