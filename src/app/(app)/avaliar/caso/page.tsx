"use client";

import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { TelaAvaliacao } from "./TelaAvaliacao";

/** `/avaliar/caso?id=…`: página fixa (abre offline); o id vem da query, no navegador. */
function Leitor() {
  const id = useSearchParams().get("id") ?? "";
  return <TelaAvaliacao key={id} casoId={id} />;
}

export default function AvaliacaoCasoPage() {
  return (
    <Suspense>
      <Leitor />
    </Suspense>
  );
}
