"use server";

import { z } from "zod";
import { listarCasos } from "@/lib/casos/repositorio";

const Entrada = z.object({
  busca: z.string().trim().min(2).max(200),
  testes: z.array(z.string().regex(/^[a-z0-9_]+$/).max(100)).max(50),
});

export type ResultadoCaso = {
  id: string;
  numero: number;
  tipo: "investigacao" | "avaliacao";
  queixa: string;
  hipoteseFinal: string | null;
  diagnosticoId: string | null;
  regiaoId: string | null;
  status: "em_investigacao" | "confirmado";
};

/** Meus casos que casam com o texto (queixa, hipótese final ou testes registrados). */
export async function buscarCasos(busca: string, testes: string[]): Promise<ResultadoCaso[]> {
  const e = Entrada.safeParse({ busca, testes });
  if (!e.success) return [];
  const casos = await listarCasos({ busca: e.data.busca, testes: e.data.testes });
  return casos.slice(0, 30).map((c) => ({
    id: c.id,
    numero: c.numero,
    tipo: c.tipo,
    queixa: c.queixa,
    hipoteseFinal: c.hipoteseFinal,
    diagnosticoId: c.diagnosticoId,
    regiaoId: c.regiaoId,
    status: c.status,
  }));
}
