"use client";

import { useRouter } from "next/navigation";
import { PerguntasEscala } from "@/components/PerguntasEscala";
import type { Escala } from "@/conteudo/schema";
import type { ResultadoAcao } from "@/lib/pacientes";

type Props = {
  pacienteId: string;
  escala: Escala;
  registrar: (pacienteId: string, escalaId: string, respostas: Record<string, number>) => Promise<ResultadoAcao>;
};

export function Aplicar({ pacienteId, escala, registrar }: Props) {
  const roteador = useRouter();
  return (
    <PerguntasEscala
      escala={escala}
      rotuloEnviar="Salvar avaliação"
      aoEnviar={async (respostas) => {
        const r = await registrar(pacienteId, escala.id, respostas);
        if (r.ok) {
          roteador.push(`/pacientes/${pacienteId}?aba=avaliacoes`);
          return null;
        }
        return r.erros._form ?? "Não foi possível salvar. Tente novamente.";
      }}
    />
  );
}
