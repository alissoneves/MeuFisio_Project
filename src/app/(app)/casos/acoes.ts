"use server";

import { z } from "zod";
import { atualizarCampos, ErroRepositorio } from "@/lib/casos/repositorio";
import type { CasoSalvo } from "@/lib/casos/tipos";

export type ResultadoAcao = { ok: true; caso: CasoSalvo } | { ok: false; erro: string };

const Id = z.uuid();

async function aplicar(id: string, campos: Parameters<typeof atualizarCampos>[1]): Promise<ResultadoAcao> {
  if (!Id.safeParse(id).success) return { ok: false, erro: "Caso inválido." };
  try {
    const caso = await atualizarCampos(id, campos);
    return caso ? { ok: true, caso } : { ok: false, erro: "Caso não encontrado." };
  } catch (e) {
    if (e instanceof ErroRepositorio) return { ok: false, erro: "Não foi possível salvar. Tente de novo." };
    throw e;
  }
}

export async function alterarStatus(id: string, status: string): Promise<ResultadoAcao> {
  const s = z.enum(["em_investigacao", "confirmado"]).safeParse(status);
  if (!s.success) return { ok: false, erro: "Status inválido." };
  return aplicar(id, { status: s.data });
}

export async function definirHipoteseFinal(id: string, texto: string): Promise<ResultadoAcao> {
  const t = z.string().max(300).safeParse(typeof texto === "string" ? texto.trim() : texto);
  if (!t.success) return { ok: false, erro: "Hipótese com até 300 caracteres." };
  return aplicar(id, { hipoteseFinal: t.data || null });
}

export async function salvarAnotacoes(id: string, texto: string): Promise<ResultadoAcao> {
  const t = z.string().max(5000).safeParse(texto);
  if (!t.success) return { ok: false, erro: "Anotações com até 5000 caracteres." };
  return aplicar(id, { anotacoes: t.data });
}
