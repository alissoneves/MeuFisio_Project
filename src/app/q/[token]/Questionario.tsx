"use client";

import { useState } from "react";
import { PerguntasEscala } from "@/components/PerguntasEscala";
import type { Escala } from "@/conteudo/schema";
import { enviarRespostas } from "./acoes";

export function Questionario({ token, primeiroNome, escala }: { token: string; primeiroNome: string; escala: Escala }) {
  const [enviado, setEnviado] = useState(false);
  if (enviado) {
    return (
      <p className="grande-aviso" role="status">
        Obrigado, {primeiroNome}! Suas respostas foram enviadas.
      </p>
    );
  }
  return (
    <>
      <h1 className="grande-titulo">Olá, {primeiroNome}! Responda rapidinho.</h1>
      <PerguntasEscala
        escala={escala}
        rotuloEnviar="Enviar respostas"
        aoEnviar={async (respostas) => {
          const r = await enviarRespostas(token, respostas);
          if (r === "ok") {
            setEnviado(true);
            return null;
          }
          return "Link inválido ou expirado.";
        }}
      />
    </>
  );
}
