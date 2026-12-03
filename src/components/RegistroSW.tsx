"use client";

import { SerwistProvider } from "@serwist/turbopack/react";
import type { ReactNode } from "react";

export function RegistroSW({ children }: { children: ReactNode }) {
  return (
    // reloadOnOnline desligado: o evento "online" chega até com navigator.onLine=false
    // (rede oscilando) e o reload cancelava a navegação em curso — offline, voltava
    // para a tela anterior e /investigar/novo criava outro caso. A volta da conexão
    // já é tratada no app (SincronizarCasos envia os casos pendentes).
    <SerwistProvider
      swUrl="/serwist/sw.js"
      disable={process.env.NODE_ENV === "development"}
      reloadOnOnline={false}
    >
      {children}
    </SerwistProvider>
  );
}
