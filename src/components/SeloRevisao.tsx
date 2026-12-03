"use client";

import { useLiberacoes } from "@/lib/liberacoes";
import { BotaoRevisao } from "./BotaoRevisao";

/**
 * Selo discreto "conteúdo em revisão" enquanto o item (no hash atual) não foi revisado.
 * Para revisor/admin, no lugar do selo aparecem os controles de revisão.
 */
export function SeloRevisao({ item, hash }: { item: string; hash: string | undefined }) {
  const { revisado, papel } = useLiberacoes();
  if (papel === "revisor" || papel === "admin") return <BotaoRevisao item={item} hash={hash} />;
  if (hash && revisado(item, hash)) return null;
  return <span className="selo-revisao">conteúdo em revisão</span>;
}
