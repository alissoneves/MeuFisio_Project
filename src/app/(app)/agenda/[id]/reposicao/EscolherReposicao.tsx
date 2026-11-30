"use client";

import { useState } from "react";
import { dataDoInstante, horaCurta } from "@/lib/agenda";
import type { ResultadoAcao } from "@/lib/pacientes";
import { descreverData } from "@/lib/whatsapp";

type Aula = { turma_id: string; turma_nome: string; inicio: string; vagas: number };

type Props = {
  origemId: string;
  aulas: Aula[];
  marcar: (origemId: string, turmaId: string, inicioISO: string) => Promise<ResultadoAcao>;
};

export function EscolherReposicao({ origemId, aulas, marcar }: Props) {
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  async function aoMarcar(a: Aula) {
    setOcupado(true);
    setErro(null);
    // Em caso de sucesso a ação redireciona para a agenda do dia; só volta aqui com erro.
    const r = await marcar(origemId, a.turma_id, a.inicio);
    if (r && !r.ok) setErro(r.erros._form ?? "Não foi possível marcar a reposição.");
    setOcupado(false);
  }

  if (aulas.length === 0) {
    return (
      <section className="cartao hoje-vazio">
        <p style={{ margin: 0 }}>Nenhuma aula com vaga nos próximos 30 dias.</p>
      </section>
    );
  }

  return (
    <>
      <ul className="lista-pacientes">
        {aulas.map((a) => {
          const quando = new Date(a.inicio);
          return (
            <li key={`${a.turma_id}-${a.inicio}`} className="cartao item-lista" style={{ justifyContent: "space-between", gap: 12 }}>
              <span>
                <strong>{`${descreverData(dataDoInstante(quando))}, ${horaCurta(quando)}`}</strong>
                <br />
                <small className="vazio">{`${a.turma_nome} · ${a.vagas} ${a.vagas === 1 ? "vaga" : "vagas"}`}</small>
              </span>
              <button
                type="button"
                className="botao-forte"
                disabled={ocupado}
                aria-label={`Marcar ${descreverData(dataDoInstante(quando))}, ${horaCurta(quando)}`}
                onClick={() => void aoMarcar(a)}
              >
                Marcar
              </button>
            </li>
          );
        })}
      </ul>
      {erro ? (
        <p role="alert" className="erro-campo">
          {erro}
        </p>
      ) : null}
    </>
  );
}
