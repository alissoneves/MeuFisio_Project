"use client";

import { useSyncExternalStore } from "react";

const MINUTO = 60_000;
const nada = () => () => {};
// Snapshot estável dentro do mesmo minuto (useSyncExternalStore exige valor estável).
const minutoAtual = () => Math.floor(Date.now() / MINUTO);
const noServidor = () => null;

/**
 * Agora (precisão de minuto) só no navegador. Na pré-renderização do servidor o
 * relógio não pode ser lido: devolve null e quem usa omite o "há N dias".
 */
export function useAgora(): number | null {
  const minuto = useSyncExternalStore(nada, minutoAtual, noServidor);
  return minuto === null ? null : minuto * MINUTO;
}
