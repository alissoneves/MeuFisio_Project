import type { ReactNode } from "react";
import { ProvedorLiberacoes } from "@/lib/liberacoes";

/** Telas logadas. As liberações do conteúdo (revisão) continuam disponíveis para o admin. */
export default function LayoutApp({ children }: { children: ReactNode }) {
  return (
    <ProvedorLiberacoes>
      <div className="app-conteudo">{children}</div>
    </ProvedorLiberacoes>
  );
}
