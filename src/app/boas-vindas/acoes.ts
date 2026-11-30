"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { errosPorCampo, MSG_TELEFONE, normalizarTelefoneBR, type ResultadoAcao } from "@/lib/pacientes";
import { SEGMENTOS } from "@/lib/segmento";
import { criarClienteServidor } from "@/lib/supabase/servidor";

const texto = (max: number) =>
  z
    .string()
    .trim()
    .max(max, "Texto muito longo.")
    .nullish()
    .transform((v) => (v ? v : null));

const esquema = z.object({
  nome: z
    .string({ error: "Informe o nome do consultório." })
    .trim()
    .min(2, "Informe o nome do consultório.")
    .max(120, "Nome muito longo."),
  segmento: z.enum(SEGMENTOS as [string, ...string[]], { error: "Escolha como você atende." }),
  crefito: texto(60),
  telefone: z
    .string()
    .trim()
    .nullish()
    .refine((v) => !v || normalizarTelefoneBR(v) !== null, MSG_TELEFONE)
    .transform((v) => (v ? normalizarTelefoneBR(v) : null)),
  cidade: texto(100),
});

/** Cria o consultório do usuário e o leva para a tela Hoje. */
export async function criarOrganizacao(form: FormData): Promise<ResultadoAcao> {
  const lido = esquema.safeParse(Object.fromEntries(form.entries()));
  if (!lido.success) return { ok: false, erros: errosPorCampo(lido.error) };
  const d = lido.data;

  const supabase = await criarClienteServidor();
  const { error } = await supabase.rpc("criar_organizacao", {
    p_nome: d.nome,
    p_segmento: d.segmento,
    p_crefito: d.crefito,
    p_telefone: d.telefone,
    p_cidade: d.cidade,
  });
  // Toque duplo ou voltar e reenviar: o consultório já existe, então segue para o início.
  if (error && !error.message.includes("Você já tem um consultório.")) {
    return { ok: false, erros: { _form: "Não foi possível salvar. Tente novamente." } };
  }
  redirect("/");
}
