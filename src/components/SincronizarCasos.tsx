"use client";

import { useEffect } from "react";
import { registrarSincronizacaoAutomatica } from "@/lib/casos/fila-offline";

/** Envia os casos pendentes ao abrir o app e sempre que a conexão volta. */
export function SincronizarCasos() {
  useEffect(() => registrarSincronizacaoAutomatica(), []);
  return null;
}
