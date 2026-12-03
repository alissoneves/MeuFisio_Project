import { guardarDoServidor, obterRegistroLocal, salvarLocal, sincronizarAgora } from "./fila-offline";
import type { CasoLocal } from "./tipos";

/**
 * Caso para abrir: cópia pendente do aparelho (edição ainda não enviada) vence;
 * senão a versão do servidor (pode ter sido editada no detalhe ou em outro
 * aparelho), que também atualiza a cópia local — a não ser que a local seja
 * mais nova (resposta velha); offline, a cópia local.
 */
export async function lerCaso(id: string): Promise<CasoLocal | null> {
  const local = await obterRegistroLocal(id).catch(() => undefined);
  if (local?.pendente) return local.caso;
  try {
    const r = await fetch(`/api/casos/${encodeURIComponent(id)}`);
    if (r.ok) {
      const { caso } = (await r.json()) as { caso: CasoLocal };
      if (local && local.caso.revisao > caso.revisao) return local.caso;
      await guardarDoServidor(caso).catch(() => undefined);
      return caso;
    }
  } catch {
    /* offline */
  }
  return local?.caso ?? null;
}

/** Grava no aparelho e dispara o envio (sem esperar a rede). */
export async function persistirCaso(c: CasoLocal): Promise<void> {
  await salvarLocal(c);
  void sincronizarAgora();
}
