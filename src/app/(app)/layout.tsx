import type { ReactNode } from "react";

/**
 * Telas logadas. As liberações do conteúdo de estudo (revisão) só interessam às telas de admin, que as carregam
 * sozinhas (`useLiberacoes` sem provedor). Antes, todo carregamento de tela fazia 4 chamadas ao Supabase pelo navegador.
 */
export default function LayoutApp({ children }: { children: ReactNode }) {
  return <div className="app-conteudo">{children}</div>;
}
