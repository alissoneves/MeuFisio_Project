"use client";

import { useState } from "react";
import { marcarSugestaoAplicada } from "../revisao/acoes";

export type Sugestao = { id: string; item: string; texto: string; autor: string; aplicada: boolean; criadoEm: string };

/** Sugestões dos revisores para o autor aplicar no conteúdo. */
export function ListaSugestoes({ sugestoes: iniciais }: { sugestoes: Sugestao[] }) {
  const [sugestoes, setSugestoes] = useState(iniciais);
  const [msg, setMsg] = useState<string | null>(null);

  async function aplicar(id: string) {
    setMsg(null);
    try {
      await marcarSugestaoAplicada(id);
      setSugestoes((s) => s.map((x) => (x.id === id ? { ...x, aplicada: true } : x)));
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Não foi possível salvar.");
    }
  }

  if (sugestoes.length === 0) return <p className="vazio">Nenhuma sugestão ainda.</p>;
  const pendentes = sugestoes.filter((s) => !s.aplicada).length;
  return (
    <div className="painel-admin">
      <p className="vazio">
        {pendentes} pendente(s) de {sugestoes.length}.
      </p>
      {msg ? (
        <p className="erro" role="alert">
          {msg}
        </p>
      ) : null}
      <ul className="lista-sugestoes">
        {sugestoes.map((s) => (
          <li key={s.id} className={s.aplicada ? "cartao aplicada" : "cartao"}>
            <code>{s.item}</code>
            <p>{s.texto}</p>
            <small className="vazio">
              {s.autor} · {new Date(s.criadoEm).toLocaleDateString("pt-BR")}
            </small>
            {s.aplicada ? (
              <span className="tag ok">Aplicada</span>
            ) : (
              <button type="button" className="botao-secundario" onClick={() => aplicar(s.id)}>
                Aplicada
              </button>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
