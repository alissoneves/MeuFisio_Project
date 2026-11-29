import type { ReactNode } from "react";
import { AquecerTelas } from "@/components/AquecerTelas";
import { SincronizarCasos } from "@/components/SincronizarCasos";
import { ProvedorLiberacoes } from "@/lib/liberacoes";

/** Telas logadas: uma leitura de liberações compartilhada, a fila offline de casos e as telas guardadas para offline. */
export default function LayoutApp({ children }: { children: ReactNode }) {
  return (
    <ProvedorLiberacoes>
      <SincronizarCasos />
      <AquecerTelas />
      <div className="app-conteudo">{children}</div>
    </ProvedorLiberacoes>
  );
}
