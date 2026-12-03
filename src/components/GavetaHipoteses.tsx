"use client";

import { useState } from "react";
import type { Hipotese, NivelHipotese } from "@/motor/investigacao";
import { SeloRevisao } from "./SeloRevisao";

export const FRASE_HIPOTESES = "Hipóteses para você confirmar com testes e com seu preceptor — não é um diagnóstico.";
export const ROTULO_NIVEL: Record<NivelHipotese, string> = { alta: "Alta", media: "Média", baixa: "Baixa" };

type Props = {
  hipoteses: Hipotese[];
  regiaoId: string;
  hashes: Record<string, string>;
  semDados: boolean;
};

/** Gaveta inferior com as hipóteses (Alta/Média/Baixa — nunca porcentagens). */
export function GavetaHipoteses({ hipoteses, regiaoId, hashes, semDados }: Props) {
  const [aberta, setAberta] = useState(true);
  return (
    <aside className={aberta ? "gaveta aberta" : "gaveta"} aria-label="Hipóteses">
      <button type="button" className="gaveta-alca" aria-expanded={aberta} onClick={() => setAberta(!aberta)}>
        <span className="gaveta-puxador" aria-hidden="true" />
        <b>Hipóteses</b>
        <small>atualiza a cada resposta</small>
      </button>
      {aberta ? (
        <div className="gaveta-corpo">
          {semDados ? (
            <p className="vazio">Responda as perguntas para ver as hipóteses.</p>
          ) : (
            <ul className="lista-hipoteses">
              {hipoteses.map((h) => (
                <li key={h.condicaoId}>
                  <span>
                    <span>{h.nome}</span>{" "}
                    <SeloRevisao
                      item={`condicao:${regiaoId}.${h.condicaoId}`}
                      hash={hashes[`condicao:${regiaoId}.${h.condicaoId}`]}
                    />
                  </span>
                  <span className={`nivel nivel-${h.nivel}`}>{ROTULO_NIVEL[h.nivel]}</span>
                </li>
              ))}
            </ul>
          )}
          <p className="frase-obrigatoria">{FRASE_HIPOTESES}</p>
        </div>
      ) : null}
    </aside>
  );
}
