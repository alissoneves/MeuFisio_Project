"use client";

import { useState } from "react";
import { MSG_SEM_REDE } from "@/lib/mensagens";
import type { ResultadoAcao } from "@/lib/pacientes";
import { INTERVALOS_REENVIO } from "@/lib/reenvios";

type Props = {
  pacienteId: string;
  escalaId: string;
  nomeEscala: string;
  atual: number | null;
  programar: (pacienteId: string, escalaId: string, intervalo: number | null) => Promise<ResultadoAcao>;
};

/** "Repetir a cada…": o app lembra em Hoje quando é hora de reenviar (o envio continua manual, pelo WhatsApp). */
export function ReenvioSelect({ pacienteId, escalaId, nomeEscala, atual, programar }: Props) {
  const [valor, setValor] = useState<number | null>(atual);
  const [erro, setErro] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  async function mudar(texto: string) {
    const novo = texto === "" ? null : Number(texto);
    const anterior = valor;
    setValor(novo);
    setErro(null);
    setAviso(null);
    try {
      const r = await programar(pacienteId, escalaId, novo);
      if (r.ok) setAviso("Lembrete salvo.");
      else {
        setValor(anterior);
        setErro(Object.values(r.erros)[0] ?? "Não foi possível salvar.");
      }
    } catch {
      setValor(anterior);
      setErro(MSG_SEM_REDE);
    }
  }

  const id = `reenvio-${escalaId}`;
  return (
    <div className="campo">
      <label htmlFor={id}>{`Repetir ${nomeEscala}`}</label>
      <select id={id} value={valor === null ? "" : String(valor)} onChange={(e) => void mudar(e.target.value)}>
        <option value="">Não repetir</option>
        {INTERVALOS_REENVIO.map((d) => (
          <option key={d} value={String(d)}>{`A cada ${d} dias`}</option>
        ))}
      </select>
      {erro ? (
        <p role="alert" className="erro-campo">
          {erro}
        </p>
      ) : null}
      {aviso ? <p role="status">{aviso}</p> : null}
    </div>
  );
}
