import { z } from "zod";

/** ID snake_case ASCII. */
export const IdSchema = z
  .string()
  .regex(/^[a-z0-9]+(_[a-z0-9]+)*$/, "ID deve ser snake_case ASCII");
export const PmidSchema = z.string().regex(/^\d+$/, "PMID deve ser numérico");
export const PesoSchema = z.number().int().min(-5).max(5);
export const PesosSchema = z.record(IdSchema, PesoSchema);

export const AREAS = [
  "ortopedia",
  "neurologica",
  "cardiorrespiratoria",
  "pelvica",
  "pediatrica",
  "geriatria",
] as const;
export const AreaIdSchema = z.enum(AREAS);
export type AreaId = z.infer<typeof AreaIdSchema>;

export const ArtigoSchema = z.strictObject({
  titulo: z.string().min(1),
  ano: z.number().int(),
  revista: z.string().min(1),
});
export type Artigo = z.infer<typeof ArtigoSchema>;
export const ArtigosSchema = z.record(PmidSchema, ArtigoSchema);

export const TesteSchema = z.strictObject({
  id: IdSchema,
  nome: z.string().min(1),
  sinonimos: z.array(z.string()).default([]),
  regiao: IdSchema,
  como_fazer: z.string().min(1),
  interpretacao: z.string().min(1),
  pesos: z.strictObject({
    positivo: PesosSchema.default({}),
    negativo: PesosSchema.default({}),
  }),
});
export type Teste = z.infer<typeof TesteSchema>;

export const NIVEIS = ["baixo", "moderado", "alto", "neutro"] as const;
export const FaixaSchema = z.strictObject({
  min: z.number().int(),
  max: z.number().int(),
  nivel: z.enum(NIVEIS),
  interpretacao: z.string().min(1),
});
export type Faixa = z.infer<typeof FaixaSchema>;
export const ItemEscalaSchema = z.strictObject({
  id: IdSchema,
  texto: z.string().min(1),
  opcoes: z
    .array(z.strictObject({ valor: z.number().int(), rotulo: z.string().min(1) }))
    .min(1),
});
export const EscalaSchema = z.strictObject({
  id: IdSchema,
  nome: z.string().min(1),
  referencia: z.string().min(1),
  licenca: z.enum(["livre", "protegida"]),
  /** livre: onde a licença foi verificada; protegida: quem detém os direitos. */
  fonte_licenca: z.string().optional(),
  itens: z.array(ItemEscalaSchema).optional(),
  faixas: z.array(FaixaSchema).min(1),
});
export type Escala = z.infer<typeof EscalaSchema>;

export type Expressao =
  | { resposta: { pergunta: string; em: string[] } }
  | { todas: Expressao[] }
  | { alguma: Expressao[] }
  | { nao: Expressao };
export const ExpressaoSchema: z.ZodType<Expressao> = z.lazy(() =>
  z.union([
    z.strictObject({
      resposta: z.strictObject({ pergunta: IdSchema, em: z.array(z.string()) }),
    }),
    z.strictObject({ todas: z.array(ExpressaoSchema) }),
    z.strictObject({ alguma: z.array(ExpressaoSchema) }),
    z.strictObject({ nao: ExpressaoSchema }),
  ]),
);

export const OpcaoSchema = z.strictObject({
  id: IdSchema,
  rotulo: z.string().min(1),
  pesos: PesosSchema.default({}),
  red_flag: z
    .strictObject({ motivo: z.string().min(1), orientacao: z.string().min(1) })
    .optional(),
  /** Pede atenção antes de seguir (ex.: "Não sei" nos sinais de alerta), sem encaminhar. */
  aviso: z
    .strictObject({ motivo: z.string().min(1), orientacao: z.string().min(1) })
    .optional(),
});
export type Opcao = z.infer<typeof OpcaoSchema>;

export const PerguntaSchema = z.strictObject({
  id: IdSchema,
  texto: z.string().min(1),
  porque: z.string().min(1),
  mostrar_se: ExpressaoSchema.nullable().default(null),
  opcoes: z.array(OpcaoSchema).min(1),
  pre_resposta: z
    .array(z.strictObject({ termos: z.array(z.string()).min(1), opcao: IdSchema }))
    .optional(),
});
export type Pergunta = z.infer<typeof PerguntaSchema>;

export const ItemCondutaSchema = z.strictObject({
  id: IdSchema,
  descricao: z.string().min(1),
  pmids: z.array(PmidSchema),
});
export type ItemConduta = z.infer<typeof ItemCondutaSchema>;

export const CondicaoSchema = z.strictObject({
  id: IdSchema,
  nome: z.string().min(1),
  descricao: z.string().min(1),
  testes: z.array(IdSchema),
  conduta: z.array(ItemCondutaSchema),
});
export type Condicao = z.infer<typeof CondicaoSchema>;

export const RegiaoSchema = z.strictObject({
  id: IdSchema,
  nome: z.string().min(1),
  lados: z.boolean(),
  palavras_chave: z.array(z.string()).default([]),
  perguntas: z.array(PerguntaSchema),
  condicoes: z.array(CondicaoSchema),
});
export type Regiao = z.infer<typeof RegiaoSchema>;

export const EtapaSchema = z.discriminatedUnion("tipo", [
  z.strictObject({
    id: IdSchema,
    titulo: z.string().min(1),
    tipo: z.literal("checklist"),
    itens: z.array(z.string()).min(1),
  }),
  z.strictObject({
    id: IdSchema,
    titulo: z.string().min(1),
    tipo: z.literal("escala"),
    escala: IdSchema,
  }),
  z.strictObject({
    id: IdSchema,
    titulo: z.string().min(1),
    tipo: z.literal("medida"),
    medida: z.strictObject({ rotulo: z.string().min(1), unidade: z.string() }),
  }),
]);
export type Etapa = z.infer<typeof EtapaSchema>;

export const DiagnosticoSchema = z.strictObject({
  id: IdSchema,
  area: AreaIdSchema,
  nome: z.string().min(1),
  sinonimos: z.array(z.string()).default([]),
  seguranca: z.array(z.string()).default([]),
  etapas: z.array(EtapaSchema),
  objetivos: z
    .array(z.strictObject({ fase: z.string().min(1), texto: z.string().min(1) }))
    .default([]),
  conduta: z.array(ItemCondutaSchema),
});
export type Diagnostico = z.infer<typeof DiagnosticoSchema>;

export const TermoGlossarioSchema = z.strictObject({
  id: IdSchema,
  termo: z.string().min(1),
  sinonimos: z.array(z.string()).default([]),
  definicao: z.string().min(1),
  contexto: z.string().optional(),
});
export type TermoGlossario = z.infer<typeof TermoGlossarioSchema>;
export const GlossarioSchema = z.array(TermoGlossarioSchema);

export const CasoExemploSchema = z.strictObject({
  regiao: IdSchema,
  respostas: z.record(IdSchema, z.string()),
  testes: z.record(IdSchema, z.enum(["positivo", "negativo"])).default({}),
  espera: z.strictObject({
    primeira: IdSchema,
    nivel: z.enum(["alta", "media", "baixa"]),
    /** obrigatório (true) quando o caso tem sinal de alerta */
    encaminhar: z.boolean().optional(),
  }),
});
export type CasoExemplo = z.infer<typeof CasoExemploSchema>;

export type PacoteConteudo = {
  versao: string;
  artigos: Record<string, Artigo>;
  testes: Record<string, Teste>;
  escalas: Record<string, Escala>;
  regioes: Record<string, Regiao>;
  diagnosticos: Record<string, Diagnostico>;
  glossario: TermoGlossario[];
  hashes: Record<string, string>;
};
