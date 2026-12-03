"use client";

import { useEffect, useRef } from "react";
import type { Alerta } from "@/motor/investigacao";
import { Icone } from "./icones/Icone";

/** Modal de sinal de alerta (ou de aviso, que não encaminha): motivo, orientação e "Entendi". */
export function AlertaRedFlag({ alerta, aoEntender }: { alerta: Alerta; aoEntender(): void }) {
  const botao = useRef<HTMLButtonElement>(null);
  useEffect(() => botao.current?.focus(), [alerta.chave]);
  return (
    <div className="modal-fundo">
      <div
        className={alerta.aviso ? "modal alerta-red-flag alerta-aviso" : "modal alerta-red-flag"}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="alerta-titulo"
        aria-describedby="alerta-motivo"
      >
        <p id="alerta-titulo" className="alerta-titulo">
          <Icone nome="alerta" tamanho={20} /> {alerta.aviso ? "Antes de seguir" : "Sinal de alerta"}
        </p>
        <p id="alerta-motivo" className="alerta-motivo">
          {alerta.motivo}
        </p>
        <p className="alerta-orientacao">{alerta.orientacao}</p>
        <button ref={botao} type="button" className="botao-primario" onClick={aoEntender}>
          Entendi
        </button>
      </div>
    </div>
  );
}
