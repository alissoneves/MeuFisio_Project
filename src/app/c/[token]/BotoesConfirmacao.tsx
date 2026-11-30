"use client";

import { useState, useTransition } from "react";
import { confirmarPresenca, pedirRemarcacao } from "./acoes";

type Estado = "inicial" | "confirmado" | "remarcar" | "invalido";

export function BotoesConfirmacao({
  token,
  jaConfirmado,
  profissional,
}: {
  token: string;
  jaConfirmado: boolean;
  profissional: string;
}) {
  const [estado, setEstado] = useState<Estado>(jaConfirmado ? "confirmado" : "inicial");
  const [pendente, iniciar] = useTransition();

  function agir(acao: typeof confirmarPresenca, proximo: Estado) {
    iniciar(async () => {
      setEstado((await acao(token)) === "ok" ? proximo : "invalido");
    });
  }

  if (estado === "confirmado") return <p className="grande-aviso" role="status">Presença confirmada.</p>;
  if (estado === "remarcar") {
    return (
      <p className="grande-aviso" role="status">
        {profissional} recebeu o aviso e vai combinar outro horário com você.
      </p>
    );
  }
  if (estado === "invalido") return <p className="grande-aviso" role="alert">Link inválido ou expirado.</p>;

  return (
    <>
      <button type="button" className="botao-forte botao-grande" disabled={pendente} onClick={() => agir(confirmarPresenca, "confirmado")}>
        Confirmar
      </button>
      <button type="button" className="botao-secundario botao-grande" disabled={pendente} onClick={() => agir(pedirRemarcacao, "remarcar")}>
        Preciso remarcar
      </button>
    </>
  );
}
