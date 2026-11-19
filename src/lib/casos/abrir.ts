import { enviarCaso, obterLocal, salvarLocal, sincronizar } from "./fila-offline";
import type { CasoLocal } from "./tipos";

/** Cópia do aparelho; se não houver, tenta o servidor (caso salvo em outro aparelho). */
export async function lerCaso(id: string): Promise<CasoLocal | null> {
  const local = await obterLocal(id).catch(() => undefined);
  if (local) return local;
  try {
    const r = await fetch(`/api/casos/${encodeURIComponent(id)}`);
    if (r.ok) return ((await r.json()) as { caso: CasoLocal }).caso;
  } catch {
    /* offline e sem cópia local */
  }
  return null;
}

/** Grava no aparelho e dispara o envio (sem esperar a rede). */
export async function persistirCaso(c: CasoLocal): Promise<void> {
  await salvarLocal(c);
  void sincronizar(enviarCaso).catch(() => undefined);
}
