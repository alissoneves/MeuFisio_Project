"use client";

import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { NovaInvestigacao } from "./NovaInvestigacao";

/** `/investigar/novo?texto=…&regiao=…&lado=…`: página fixa (abre offline); parâmetros lidos no navegador. */
function Leitor() {
  const qs = useSearchParams();
  return (
    <NovaInvestigacao
      key={qs.toString()}
      texto={qs.get("texto") ?? ""}
      regiao={qs.get("regiao")}
      lado={qs.get("lado")}
    />
  );
}

export default function NovaInvestigacaoPage() {
  return (
    <Suspense>
      <Leitor />
    </Suspense>
  );
}
