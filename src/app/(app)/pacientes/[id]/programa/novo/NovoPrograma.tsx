"use client";

import { useRouter } from "next/navigation";
import type { ResultadoAcao } from "@/lib/pacientes";
import type { ExercicioDaBiblioteca } from "../../../../exercicios/acoes";
import { FormPrograma } from "./FormPrograma";

type Props = {
  pacienteId: string;
  hoje: string;
  exercicios: ExercicioDaBiblioteca[];
  criar: (pacienteId: string, entrada: unknown) => Promise<ResultadoAcao>;
};

export function NovoPrograma({ pacienteId, hoje, exercicios, criar }: Props) {
  const roteador = useRouter();
  return (
    <FormPrograma
      pacienteId={pacienteId}
      hoje={hoje}
      exercicios={exercicios}
      criar={criar}
      aoCriar={() => roteador.push(`/pacientes/${pacienteId}?aba=exercicios`)}
    />
  );
}
