"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { ResultadoAcao } from "@/lib/pacientes";
import type { Categoria } from "./biblioteca-acoes";

type Props = {
  categorias: Categoria[];
  criar: (nome: string, termos: string) => Promise<ResultadoAcao>;
  renomear: (id: string, nome: string) => Promise<ResultadoAcao>;
  excluir: (id: string) => Promise<ResultadoAcao>;
};

const primeiroErro = (r: ResultadoAcao | null): string | null =>
  r && !r.ok ? (Object.values(r.erros)[0] ?? "Não foi possível salvar.") : r ? null : "Não foi possível salvar.";

/** Criar, renomear e excluir (só vazias) as categorias da biblioteca. */
export function GerirCategorias({ categorias, criar, renomear, excluir }: Props) {
  const roteador = useRouter();
  const [nova, setNova] = useState("");
  const [erro, setErro] = useState<string | null>(null);

  async function executar(acao: Promise<ResultadoAcao>, aoOk?: () => void) {
    setErro(null);
    const r = await acao.catch(() => null);
    const e = primeiroErro(r);
    if (e) setErro(e);
    else {
      aoOk?.();
      roteador.refresh();
    }
  }

  return (
    <details className="cartao">
      <summary>Gerir categorias</summary>
      <div className="campos">
        <div className="campo">
          <label htmlFor="nova-categoria">Nova categoria</label>
          <input id="nova-categoria" value={nova} maxLength={40} onChange={(e) => setNova(e.target.value)} />
        </div>
        <button type="button" className="botao-secundario" onClick={() => void executar(criar(nova, `exercícios fisioterapia ${nova}`), () => setNova(""))}>
          Criar categoria
        </button>
        <ul className="lista-links">
          {categorias.map((c) => (
            <li key={c.id} className="acoes-linha">
              <span style={{ flex: 1 }}>
                {c.nome} ({c.total})
              </span>
              <button
                type="button"
                className="botao-secundario"
                onClick={() => {
                  const novoNome = window.prompt("Novo nome da categoria", c.nome);
                  if (novoNome && novoNome.trim() !== c.nome) void executar(renomear(c.id, novoNome));
                }}
              >
                Renomear {c.nome}
              </button>
              <button type="button" className="botao-secundario" disabled={c.total > 0} onClick={() => void executar(excluir(c.id))}>
                Excluir {c.nome}
              </button>
            </li>
          ))}
        </ul>
        {erro ? (
          <p role="alert" className="erro-campo">
            {erro}
          </p>
        ) : null}
      </div>
    </details>
  );
}
