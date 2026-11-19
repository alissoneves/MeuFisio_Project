"use client";

import { useState } from "react";
import { CabecalhoApp } from "@/components/CabecalhoApp";
import { ListaDiagnosticos } from "@/components/ListaDiagnosticos";
import { NavInferior } from "@/components/NavInferior";
import { NOMES_AREAS, SeletorArea } from "@/components/SeletorArea";
import { usePacoteConteudo } from "@/conteudo/carregar";
import type { AreaId } from "@/conteudo/schema";
import { useLiberacoes } from "@/lib/liberacoes";
import { normalizar } from "@/motor/texto";

/** `/avaliar`: escolher a área (não liberadas = em breve) e o diagnóstico, com busca por nome/sinônimos. */
export function EscolherAvaliacao() {
  const { pacote, carregando } = usePacoteConteudo();
  const lib = useLiberacoes();
  const [area, setArea] = useState<AreaId | null>(null);
  const [busca, setBusca] = useState("");

  const liberada = (a: AreaId) => lib.liberado(`area:${a}`);
  const q = normalizar(busca);
  const diagnosticos = pacote
    ? Object.values(pacote.diagnosticos)
        .filter((d) => liberada(d.area))
        .filter((d) => (area ? d.area === area : true))
        .filter((d) => !q || [d.nome, ...d.sinonimos].some((t) => normalizar(t).includes(q)))
        .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"))
    : [];
  const mostrarLista = Boolean(area || q);

  return (
    <>
      <CabecalhoApp />
      <main className="pagina">
        <h1 className="titulo-pagina">Avaliar paciente</h1>
        <p className="rotulo-secao">1 · Área</p>
        <SeletorArea selecionada={area} liberada={liberada} aoEscolher={setArea} />

        <p className="rotulo-secao">2 · Diagnóstico</p>
        <form className="busca-inicio" role="search" onSubmit={(e) => e.preventDefault()}>
          <input
            type="search"
            aria-label="Buscar diagnóstico"
            placeholder="Buscar diagnóstico…"
            value={busca}
            maxLength={100}
            onChange={(e) => setBusca(e.target.value)}
          />
        </form>

        {!pacote ? (
          <p className="vazio">{carregando ? "Carregando…" : "Não foi possível carregar o conteúdo."}</p>
        ) : !mostrarLista ? (
          <p className="vazio">Escolha uma área ou busque pelo nome do diagnóstico.</p>
        ) : diagnosticos.length === 0 ? (
          <p className="vazio">
            {area ? `Nenhum diagnóstico disponível em ${NOMES_AREAS[area]} ainda.` : "Nenhum diagnóstico encontrado."}
          </p>
        ) : (
          <ListaDiagnosticos diagnosticos={diagnosticos} hashes={pacote.hashes} />
        )}
      </main>
      <NavInferior />
    </>
  );
}
