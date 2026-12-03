"use client";

import { useEffect, useState } from "react";
import { aoConflitar } from "./fila-offline";

export const AVISO_CONFLITO = "Este caso foi alterado em outro aparelho. Mostramos a versão mais recente.";

/**
 * Contador que muda quando a sincronização troca este caso pela versão de
 * outro aparelho: a tela o usa como dependência para reler o caso (e não
 * continuar a partir da versão perdida) e mostra `AVISO_CONFLITO`.
 */
export function useRecargaPorConflito(casoId: string, aoConflito: () => void): number {
  const [recarga, setRecarga] = useState(0);
  useEffect(
    () =>
      aoConflitar((conflitos) => {
        if (!conflitos.some((c) => c.id === casoId)) return;
        setRecarga((n) => n + 1);
        aoConflito();
      }),
    // aoConflito é um setter estável de quem chama.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [casoId],
  );
  return recarga;
}
