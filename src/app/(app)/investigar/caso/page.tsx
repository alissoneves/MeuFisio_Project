"use client";

import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { TelaInvestigacao } from "./TelaInvestigacao";

/** `/investigar/caso?id=…`: página fixa (abre offline); o id vem da query, no navegador. */
function Leitor() {
  const id = useSearchParams().get("id") ?? "";
  return <TelaInvestigacao key={id} casoId={id} />;
}

export default function InvestigarCasoPage() {
  return (
    <Suspense>
      <Leitor />
    </Suspense>
  );
}
