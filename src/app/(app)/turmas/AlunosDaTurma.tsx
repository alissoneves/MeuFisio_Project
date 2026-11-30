"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { ResultadoAcao } from "@/lib/pacientes";

type Aluno = { id: string; nome: string };

type Props = {
  turmaId: string;
  capacidade: number;
  alunos: Aluno[];
  /** Alunos cadastrados que ainda não estão na turma. */
  disponiveis: Aluno[];
  adicionar: (turmaId: string, pacienteId: string) => Promise<ResultadoAcao>;
  remover: (turmaId: string, pacienteId: string) => Promise<void>;
};

export function AlunosDaTurma({ turmaId, capacidade, alunos, disponiveis, adicionar, remover }: Props) {
  const router = useRouter();
  const [escolhido, setEscolhido] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const cheia = alunos.length >= capacidade;

  async function aoAdicionar() {
    setOcupado(true);
    setErro(null);
    const r = await adicionar(turmaId, escolhido);
    if (r.ok) {
      setEscolhido("");
      router.refresh();
    } else {
      setErro(r.erros._form ?? "Não foi possível adicionar.");
    }
    setOcupado(false);
  }

  async function aoRemover(id: string) {
    setOcupado(true);
    await remover(turmaId, id);
    router.refresh();
    setOcupado(false);
  }

  return (
    <section className="cartao campos" aria-label="Alunos da turma">
      <h2 className="rotulo-secao">Alunos</h2>
      <p className="vazio">{`${alunos.length} de ${capacidade} vagas ocupadas`}</p>
      {alunos.length === 0 ? (
        <p className="vazio">Nenhum aluno na turma ainda.</p>
      ) : (
        <ul className="lista-links">
          {alunos.map((a) => (
            <li key={a.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
              <span>{a.nome}</span>
              <button
                type="button"
                className="botao-secundario"
                disabled={ocupado}
                aria-label={`Remover ${a.nome}`}
                onClick={() => void aoRemover(a.id)}
              >
                Remover
              </button>
            </li>
          ))}
        </ul>
      )}
      {cheia ? (
        <p className="vazio">Turma cheia: remova um aluno para incluir outro.</p>
      ) : (
        <>
          <div className="campo">
            <label htmlFor={`aluno-${turmaId}`}>Aluno</label>
            <select id={`aluno-${turmaId}`} value={escolhido} onChange={(e) => setEscolhido(e.target.value)}>
              <option value="">Escolha o aluno</option>
              {disponiveis.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.nome}
                </option>
              ))}
            </select>
          </div>
          <button type="button" className="botao-forte" disabled={!escolhido || ocupado} onClick={() => void aoAdicionar()}>
            Adicionar aluno
          </button>
        </>
      )}
      {erro ? (
        <p role="alert" className="erro-campo">
          {erro}
        </p>
      ) : null}
    </section>
  );
}
