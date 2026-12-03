export type TipoMensagem =
  | "confirmacao"
  | "lembrete"
  | "remarcacao"
  | "cobranca"
  | "exercicios"
  | "questionario"
  | "relatorio"
  | "a_caminho";

export const TIPOS_MENSAGEM: readonly TipoMensagem[] = [
  "confirmacao",
  "lembrete",
  "remarcacao",
  "cobranca",
  "exercicios",
  "questionario",
  "relatorio",
  "a_caminho",
];

const ROTULOS: Record<TipoMensagem, string> = {
  confirmacao: "Confirmação",
  lembrete: "Lembrete",
  remarcacao: "Remarcação",
  cobranca: "Cobrança",
  exercicios: "Exercícios",
  questionario: "Questionário",
  relatorio: "Relatório",
  a_caminho: "Estou a caminho",
};

export function rotuloMensagem(t: TipoMensagem): string {
  return ROTULOS[t];
}

export const VARIAVEIS = [
  "nome",
  "primeiro_nome",
  "data",
  "hora",
  "endereco",
  "profissional",
  "valor",
  "link",
] as const;

export type Variaveis = Partial<Record<(typeof VARIAVEIS)[number], string>>;

export const MODELOS_PADRAO: Record<TipoMensagem, string> = {
  confirmacao:
    "Olá, {primeiro_nome}! Aqui é {profissional}. Seu atendimento está marcado para {data}, às {hora}. Pode confirmar por aqui? {link}",
  lembrete:
    "Olá, {primeiro_nome}! Lembrando do nosso atendimento: {data}, às {hora}. Confirme por aqui: {link}",
  remarcacao:
    "Olá, {primeiro_nome}! Preciso remarcar o atendimento de {data}, às {hora}. Qual horário fica melhor para você?",
  cobranca:
    "Olá, {primeiro_nome}! Passando para lembrar do pagamento de {valor}. Qualquer dúvida, é só me chamar. Obrigado!",
  exercicios: "Olá, {primeiro_nome}! Seus exercícios estão aqui: {link}",
  questionario: "Olá, {primeiro_nome}! Pode responder este questionário rápido? {link}",
  relatorio: "Olá, {primeiro_nome}! Seu relatório de evolução está pronto: {link}",
  a_caminho: "Olá, {primeiro_nome}! Estou a caminho, chego em breve.",
};

/** Preenche `{variável}`. Conhecida e sem valor vira vazio; desconhecida fica como está. */
export function renderizarModelo(texto: string, vars: Variaveis): string {
  return texto
    .replace(/\{(\w+)\}/g, (inteiro, nome: string) =>
      (VARIAVEIS as readonly string[]).includes(nome) ? (vars[nome as keyof Variaveis] ?? "") : inteiro,
    )
    .replace(/ {2,}/g, " ")
    .trim();
}

/** `telefone` já no formato 55 + DDD + número. */
export function urlWhatsAppComTexto(telefone: string, texto: string): string {
  return `https://wa.me/${telefone}?text=${encodeURIComponent(texto)}`;
}

export function primeiroNome(nome: string): string {
  return nome.trim().split(/\s+/)[0] ?? "";
}

/** "terça, 1 de dezembro" a partir de YYYY-MM-DD. */
export function descreverData(data: string): string {
  const partes = new Intl.DateTimeFormat("pt-BR", {
    timeZone: "UTC",
    weekday: "long",
    day: "numeric",
    month: "long",
  }).formatToParts(new Date(`${data}T12:00:00Z`));
  const pega = (tipo: string) => partes.find((p) => p.type === tipo)?.value ?? "";
  return `${pega("weekday").split("-")[0]}, ${pega("day")} de ${pega("month")}`;
}

export function valorEmReais(valor: number): string {
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(valor);
}
