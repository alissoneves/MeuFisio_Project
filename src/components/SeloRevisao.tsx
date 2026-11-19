"use client";

import { useLiberacoes } from "@/lib/liberacoes";

/** Selo discreto "conteúdo em revisão" enquanto o item (no hash atual) não foi revisado. */
export function SeloRevisao({ item, hash }: { item: string; hash: string | undefined }) {
  const { revisado } = useLiberacoes();
  if (hash && revisado(item, hash)) return null;
  return <span className="selo-revisao">conteúdo em revisão</span>;
}
