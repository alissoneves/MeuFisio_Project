"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { ResultadoAcao } from "@/lib/pacientes";
import { FormModeloFicha } from "./FormModeloFicha";
import type { ModeloFicha } from "./acoes";

type Entrada = { nome: string; campos: { rotulo: string; tipo: string; unidade: string }[] };
type Props = {
  modelos: ModeloFicha[];
  criar: (entrada: Entrada) => Promise<ResultadoAcao>;
  atualizar: (id: string, entrada: Entrada) => Promise<ResultadoAcao>;
  arquivar: (id: string, ativo: boolean) => Promise<ResultadoAcao>;
};

/** Lista os modelos de ficha (editar, arquivar, reativar) e o formulário de uma ficha nova. */
export function GerirFichas({ modelos, criar, atualizar, arquivar }: Props) {
  const roteador = useRouter();
  const [erro, setErro] = useState<string | null>(null);

  async function trocar(id: string, ativo: boolean) {
    setErro(null);
    const r = await arquivar(id, ativo).catch(() => null);
    if (r?.ok) roteador.refresh();
    else setErro("Não foi possível atualizar. Tente de novo.");
  }

  return (
    <>
      {modelos.length === 0 ? <p className="vazio">Nenhuma ficha ainda. Crie a primeira abaixo.</p> : null}
      <ul className="lista-pacientes">
        {modelos.map((m) => (
          <li key={m.id} className="cartao campos">
            <div className="acoes-linha">
              <strong style={{ flex: 1 }}>{m.nome}</strong>
              {m.ativo ? null : <span className="selo-lanc cancelado">Arquivada</span>}
              <button type="button" className="botao-secundario" aria-label={`${m.ativo ? "Arquivar" : "Reativar"} ${m.nome}`} onClick={() => void trocar(m.id, !m.ativo)}>
                {m.ativo ? "Arquivar" : "Reativar"}
              </button>
            </div>
            <details>
              <summary>{`Editar ${m.nome}`}</summary>
              <FormModeloFicha inicial={m} salvar={(e) => atualizar(m.id, e)} aoSalvar={() => roteador.refresh()} />
            </details>
          </li>
        ))}
      </ul>
      {erro ? (
        <p role="alert" className="erro-campo">
          {erro}
        </p>
      ) : null}
      <section className="cartao campos" aria-label="Nova ficha">
        <h2 className="rotulo-secao">Nova ficha</h2>
        <FormModeloFicha salvar={criar} aoSalvar={() => roteador.refresh()} />
      </section>
    </>
  );
}
