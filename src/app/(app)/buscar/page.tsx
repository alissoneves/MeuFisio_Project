"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { CabecalhoApp } from "@/components/CabecalhoApp";
import { NavInferior } from "@/components/NavInferior";
import { SeloRevisao } from "@/components/SeloRevisao";
import { usePacoteConteudo } from "@/conteudo/carregar";
import { filtrarGlossario, testesQueCasam } from "@/lib/busca";
import { buscarCasos, type ResultadoCaso } from "./acoes";

const ESPERA_MS = 300;

export default function PaginaBuscar() {
  const { pacote } = usePacoteConteudo();
  const [texto, setTexto] = useState("");
  // Resultado guardado com o texto que o originou: só vale enquanto o texto for o mesmo.
  const [resposta, setResposta] = useState<{ chave: string; casos: ResultadoCaso[] | null } | null>(null);
  const consulta = useRef(0);

  const limpo = texto.trim();
  const atual = resposta && resposta.chave === limpo ? resposta : null;
  const casos = atual?.casos;
  const erroCasos = atual !== null && atual.casos === null;
  const termos = pacote ? filtrarGlossario(pacote.glossario, limpo).slice(0, 30) : [];

  useEffect(() => {
    const id = ++consulta.current;
    if (limpo.length < 2) return;
    const t = setTimeout(async () => {
      try {
        const r = await buscarCasos(limpo, pacote ? testesQueCasam(pacote, limpo) : []);
        if (id === consulta.current) setResposta({ chave: limpo, casos: r });
      } catch {
        if (id === consulta.current) setResposta({ chave: limpo, casos: null });
      }
    }, ESPERA_MS);
    return () => clearTimeout(t);
  }, [limpo, pacote]);

  function tituloCaso(c: ResultadoCaso): string {
    return c.hipoteseFinal || (c.diagnosticoId && pacote?.diagnosticos[c.diagnosticoId]?.nome) || c.queixa || "Caso";
  }

  return (
    <>
      <CabecalhoApp />
      <main className="pagina">
        <h1 className="titulo-pagina">Buscar</h1>
        <form className="busca-inicio" role="search" onSubmit={(e) => e.preventDefault()}>
          <input
            type="search"
            aria-label="Buscar no glossário e em meus casos"
            placeholder="Termo, sigla, queixa, teste…"
            value={texto}
            maxLength={200}
            autoFocus
            onChange={(e) => setTexto(e.target.value)}
          />
        </form>

        {limpo ? (
          <>
            <section className="secao-resultados" aria-label="Glossário">
              <h2>Glossário</h2>
              {termos.length === 0 ? (
                <p className="vazio">{pacote ? "Nenhum termo encontrado." : "Carregando o glossário…"}</p>
              ) : (
                <ul>
                  {termos.map((t) => (
                    <li key={t.id}>
                      <Link href={`/glossario#termo-${t.id}`} className="item-resultado">
                        <b>{t.termo}</b>
                        <small>{t.definicao}</small>
                      </Link>
                      <SeloRevisao item={`termo:${t.id}`} hash={pacote?.hashes[`termo:${t.id}`]} />
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="secao-resultados" aria-label="Meus casos">
              <h2>Meus casos</h2>
              {erroCasos ? (
                <p className="vazio">Não foi possível buscar seus casos agora (sem conexão?).</p>
              ) : !casos ? (
                <p className="vazio">{limpo.length < 2 ? "Digite ao menos 2 letras." : "Buscando…"}</p>
              ) : casos.length === 0 ? (
                <p className="vazio">Nenhum caso encontrado.</p>
              ) : (
                <ul>
                  {casos.map((c) => (
                    <li key={c.id}>
                      <Link href={`/casos/${c.id}`} className="item-resultado">
                        <b>{tituloCaso(c)}</b>
                        <small>
                          Caso #{c.numero} · {c.status === "confirmado" ? "Confirmado" : "Em investigação"}
                        </small>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </>
        ) : null}
      </main>
      <NavInferior ativa="buscar" />
    </>
  );
}
