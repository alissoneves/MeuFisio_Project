"use client";

import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { NovaAvaliacao } from "./NovaAvaliacao";

/** `/avaliar/nova?diagnostico=…&texto=…`: página fixa (abre offline); parâmetros lidos no navegador. */
function Leitor() {
  const qs = useSearchParams();
  const diagnostico = qs.get("diagnostico") ?? "";
  return <NovaAvaliacao key={diagnostico} diagnosticoId={diagnostico} texto={qs.get("texto") ?? ""} />;
}

export default function NovaAvaliacaoPage() {
  return (
    <Suspense>
      <Leitor />
    </Suspense>
  );
}
