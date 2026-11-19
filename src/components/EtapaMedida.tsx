"use client";

import { useId, useState } from "react";

/** Campo numérico que aceita vírgula ou ponto; vazio = null. */
export function CampoNumero({
  rotulo,
  valor,
  aoMudar,
}: {
  rotulo: string;
  valor: number | null;
  aoMudar(v: number | null): void;
}) {
  const id = useId();
  const [texto, setTexto] = useState(valor === null ? "" : String(valor));
  return (
    <label className="campo" htmlFor={id}>
      <span>{rotulo}</span>
      <input
        id={id}
        type="text"
        inputMode="decimal"
        value={texto}
        maxLength={12}
        onChange={(e) => {
          const t = e.target.value;
          setTexto(t);
          const n = Number(t.replace(",", "."));
          if (t.trim() === "") aoMudar(null);
          else if (Number.isFinite(n)) aoMudar(n);
        }}
      />
    </label>
  );
}

type Props = {
  titulo: string;
  rotulo: string;
  unidade: string;
  valor: number | null;
  aoMudar(v: number | null): void;
};

export function EtapaMedida({ titulo, rotulo, unidade, valor, aoMudar }: Props) {
  return (
    <section className="cartao" aria-label={titulo}>
      <h3>{titulo}</h3>
      <CampoNumero rotulo={unidade ? `${rotulo} (${unidade})` : rotulo} valor={valor} aoMudar={aoMudar} />
    </section>
  );
}
