"use client";

import { useRef, useState } from "react";
import type { ResultadoAcao } from "@/lib/pacientes";

type Props = {
  exercicioId: string;
  buscarPacientes: (q: string) => Promise<{ id: string; nome: string }[]>;
  adicionar: (pacienteId: string, exercicioId: string, observacao: string) => Promise<ResultadoAcao>;
};

/** Escolhe o paciente pelo nome; tocar nele já adiciona o exercício (com a observação, se houver). */
export function AdicionarAPaciente({ exercicioId, buscarPacientes, adicionar }: Props) {
  const [observacao, setObservacao] = useState("");
  const [pacientes, setPacientes] = useState<{ id: string; nome: string }[]>([]);
  const [erro, setErro] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  // Só vale a resposta da última busca: uma resposta lenta de antes não pode sobrescrever a mais nova.
  const ultimaBusca = useRef(0);

  async function procurar(q: string) {
    setAviso(null);
    const minha = ++ultimaBusca.current;
    const lista = q.trim() ? await buscarPacientes(q).catch(() => []) : [];
    if (minha === ultimaBusca.current) setPacientes(lista);
  }

  async function escolher(p: { id: string; nome: string }) {
    setErro(null);
    setAviso(null);
    const r = await adicionar(p.id, exercicioId, observacao).catch(() => null);
    if (r?.ok) {
      setAviso(`Adicionado a ${p.nome}.`);
      setPacientes([]);
    } else {
      setErro(r && !r.ok ? (Object.values(r.erros)[0] ?? "Não foi possível adicionar.") : "Não foi possível adicionar.");
    }
  }

  return (
    <div className="campos">
      <div className="campo">
        <label htmlFor={`obs-${exercicioId}`}>Observação (opcional)</label>
        <input id={`obs-${exercicioId}`} value={observacao} maxLength={300} onChange={(e) => setObservacao(e.target.value)} />
      </div>
      <div className="campo">
        <label htmlFor={`pac-${exercicioId}`}>Buscar paciente</label>
        <input id={`pac-${exercicioId}`} type="search" autoComplete="off" onChange={(e) => void procurar(e.target.value)} />
      </div>
      {pacientes.length > 0 ? (
        <ul className="chips">
          {pacientes.map((p) => (
            <li key={p.id} style={{ listStyle: "none" }}>
              <button type="button" className="chip" onClick={() => void escolher(p)}>
                {p.nome}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      {erro ? (
        <p role="alert" className="erro-campo">
          {erro}
        </p>
      ) : null}
      {aviso ? <p role="status">{aviso}</p> : null}
    </div>
  );
}
