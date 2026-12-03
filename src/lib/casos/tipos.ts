import { z } from "zod";
import type { EstadoAvaliacao } from "@/motor/avaliacao";
import type { EstadoInvestigacao } from "@/motor/investigacao";

export type TipoCaso = "investigacao" | "avaliacao";
export type Sexo = "M" | "F" | "outro";
export type Lado = "direito" | "esquerdo" | "central";
export type StatusCaso = "em_investigacao" | "confirmado";

/** Caso como existe no aparelho e é enviado ao servidor (`id` = `crypto.randomUUID()` no cliente). */
export type CasoLocal = {
  id: string;
  tipo: TipoCaso;
  sexo: Sexo | null;
  idade: number | null;
  queixa: string;
  regiaoId: string | null;
  lado: Lado | null;
  diagnosticoId: string | null;
  estado: EstadoInvestigacao | EstadoAvaliacao;
  resultado: unknown | null;
  versaoConteudo: string;
  status: StatusCaso;
  principalId: string | null;
  hipoteseFinal: string | null;
  redFlag: boolean;
  anotacoes: string;
  revisao: number;
  atualizadoEm: string;
};

/** Caso lido do servidor: tem `numero` (por usuário) e data de criação. */
export type CasoSalvo = CasoLocal & { numero: number; criadoEm: string };

/** Caso parecido devolvido por `GET /api/casos/parecidos` (linha da RPC `casos_parecidos`). */
export type CasoParecido = {
  id: string;
  numero: number;
  queixa: string;
  hipotese_final: string | null;
  status: StatusCaso;
  regiao_id: string | null;
  lado: Lado | null;
  criado_em: string;
  pontuacao: number;
};

const textoId = z.string().min(1).max(100);

/** Validação do corpo de `PUT /api/casos/:id` — mesmos limites das checks da tabela `casos` (Task 3). */
export const CasoLocalSchema = z.object({
  id: z.uuid(),
  tipo: z.enum(["investigacao", "avaliacao"]),
  sexo: z.enum(["M", "F", "outro"]).nullable(),
  idade: z.number().int().min(0).max(120).nullable(),
  queixa: z.string().max(1000),
  regiaoId: textoId.nullable(),
  lado: z.enum(["direito", "esquerdo", "central"]).nullable(),
  diagnosticoId: textoId.nullable(),
  estado: z.record(z.string(), z.unknown()),
  resultado: z.unknown().nullable(),
  versaoConteudo: z.string().min(1).max(100),
  status: z.enum(["em_investigacao", "confirmado"]),
  principalId: textoId.nullable(),
  hipoteseFinal: z.string().max(300).nullable(),
  redFlag: z.boolean(),
  anotacoes: z.string().max(5000),
  revisao: z.number().int().min(1),
  atualizadoEm: z.iso.datetime(),
});
