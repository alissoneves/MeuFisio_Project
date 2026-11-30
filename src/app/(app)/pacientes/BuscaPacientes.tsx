"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

/** Campo de busca que atualiza `?q=` depois de 250 ms sem digitar. */
export function BuscaPacientes({ valorInicial, rotulo }: { valorInicial: string; rotulo: string }) {
  const router = useRouter();
  const [valor, setValor] = useState(valorInicial);
  const primeira = useRef(true);

  useEffect(() => {
    if (primeira.current) {
      primeira.current = false;
      return;
    }
    const espera = setTimeout(() => {
      const termo = valor.trim();
      router.replace(termo ? `/pacientes?q=${encodeURIComponent(termo)}` : "/pacientes");
    }, 250);
    return () => clearTimeout(espera);
  }, [valor, router]);

  return (
    <input
      type="search"
      className="busca-pacientes"
      aria-label={`Buscar ${rotulo}`}
      placeholder={`Buscar ${rotulo} pelo nome`}
      value={valor}
      onChange={(e) => setValor(e.target.value)}
    />
  );
}
