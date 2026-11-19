import type { ReactNode } from "react";
import { SincronizarCasos } from "@/components/SincronizarCasos";
import { ProvedorLiberacoes } from "@/lib/liberacoes";

/** Telas logadas: uma leitura de liberações compartilhada e a fila offline de casos. */
export default function LayoutApp({ children }: { children: ReactNode }) {
  return (
    <ProvedorLiberacoes>
      <SincronizarCasos />
      <div className="app-conteudo">{children}</div>
    </ProvedorLiberacoes>
  );
}
