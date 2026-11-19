"use client";

import { useState } from "react";
import { CabecalhoApp } from "@/components/CabecalhoApp";
import { NavInferior } from "@/components/NavInferior";
import { SeloRevisao } from "@/components/SeloRevisao";
import { usePacoteConteudo } from "@/conteudo/carregar";
import type { TermoGlossario } from "@/conteudo/schema";
import { filtrarGlossario } from "@/lib/busca";
import { normalizar } from "@/motor/texto";

const letraDe = (t: TermoGlossario) => (normalizar(t.termo).charAt(0) || "#").toUpperCase();

/** Glossário: busca sem acento por termo/sinônimos, lista alfabética com índice de letras. */
export default function GlossarioPage() {
  const { pacote, carregando } = usePacoteConteudo();
  const [busca, setBusca] = useState("");

  const todos = pacote
    ? [...pacote.glossario].sort((a, b) => normalizar(a.termo).localeCompare(normalizar(b.termo), "pt-BR"))
    : [];
  const termos = busca.trim() ? filtrarGlossario(todos, busca) : todos;
  const grupos = new Map<string, TermoGlossario[]>();
  for (const t of termos) grupos.set(letraDe(t), [...(grupos.get(letraDe(t)) ?? []), t]);

  return (
    <>
      <CabecalhoApp />
      <main className="pagina">
        <h1 className="titulo-pagina">Glossário</h1>
        <form className="busca-inicio" role="search" onSubmit={(e) => e.preventDefault()}>
          <input
            type="search"
            aria-label="Buscar no glossário"
            placeholder="Termo ou sigla…"
            value={busca}
            maxLength={100}
            onChange={(e) => setBusca(e.target.value)}
          />
        </form>

        {grupos.size > 0 ? (
          <nav className="indice-letras" aria-label="Índice de letras">
            {[...grupos.keys()].map((l) => (
              <a key={l} href={`#letra-${l}`}>
                {l}
              </a>
            ))}
          </nav>
        ) : null}

        {!pacote ? (
          <p className="vazio">{carregando ? "Carregando…" : "Não foi possível carregar o glossário."}</p>
        ) : termos.length === 0 ? (
          <p className="vazio">Nenhum termo encontrado.</p>
        ) : null}

        <ul className="lista-termos" aria-label="Termos">
          {[...grupos.entries()].map(([letra, lista]) => (
            <li key={letra} id={`letra-${letra}`} className="grupo-letra">
              <p className="letra" aria-hidden="true">
                {letra}
              </p>
              <ul>
                {lista.map((t) => (
                  <li key={t.id} id={`termo-${t.id}`} className="cartao termo">
                    <h2>{t.termo}</h2>
                    {t.sinonimos.length > 0 ? <p className="vazio">{t.sinonimos.join(", ")}</p> : null}
                    <p>{t.definicao}</p>
                    {t.contexto ? <p className="contexto">{t.contexto}</p> : null}
                    <SeloRevisao item={`termo:${t.id}`} hash={pacote?.hashes[`termo:${t.id}`]} />
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      </main>
      <NavInferior />
    </>
  );
}
