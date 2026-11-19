"use client";

import { useState } from "react";
import type { Sexo } from "@/lib/casos/tipos";
import { AvisoPrivacidade } from "./AvisoPrivacidade";

const SEXOS: { v: Sexo; rotulo: string }[] = [
  { v: "F", rotulo: "Feminino" },
  { v: "M", rotulo: "Masculino" },
  { v: "outro", rotulo: "Outro" },
];

type Props = {
  sexo: Sexo | null;
  idade: number | null;
  aoConcluir(ficha: { sexo: Sexo | null; idade: number | null }): void;
  aoPular(): void;
};

/** Ficha mínima (sexo e idade), pulável. Sem nome: nenhum dado que identifique o paciente. */
export function FichaPaciente({ sexo: sexoInicial, idade: idadeInicial, aoConcluir, aoPular }: Props) {
  const [sexo, setSexo] = useState<Sexo | null>(sexoInicial);
  const [idade, setIdade] = useState(idadeInicial === null ? "" : String(idadeInicial));
  const n = Number(idade);
  const idadeValida = idade === "" || (Number.isInteger(n) && n >= 0 && n <= 120);

  return (
    <section className="cartao ficha-paciente" aria-labelledby="ficha-titulo">
      <h2 id="ficha-titulo" className="pergunta-texto">
        Sobre o paciente
      </h2>
      <div className="opcoes opcoes-linha" role="group" aria-label="Sexo">
        {SEXOS.map((s) => (
          <button
            key={s.v}
            type="button"
            className={sexo === s.v ? "opcao on" : "opcao"}
            aria-pressed={sexo === s.v}
            onClick={() => setSexo(sexo === s.v ? null : s.v)}
          >
            {s.rotulo}
          </button>
        ))}
      </div>
      <label className="campo">
        <span>Idade</span>
        <input
          type="number"
          inputMode="numeric"
          min={0}
          max={120}
          value={idade}
          onChange={(e) => setIdade(e.target.value)}
          aria-invalid={!idadeValida}
        />
      </label>
      {!idadeValida ? <p className="erro">Idade entre 0 e 120.</p> : null}
      <AvisoPrivacidade />
      <div className="acoes-linha">
        <button type="button" className="botao-secundario" onClick={aoPular}>
          Pular
        </button>
        <button
          type="button"
          className="botao-primario"
          disabled={!idadeValida}
          onClick={() => aoConcluir({ sexo, idade: idade === "" ? null : n })}
        >
          Continuar
        </button>
      </div>
    </section>
  );
}
