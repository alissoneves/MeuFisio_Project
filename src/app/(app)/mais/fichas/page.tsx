import { connection } from "next/server";
import { Suspense } from "react";
import { CabecalhoApp } from "@/components/CabecalhoApp";
import { NavApp } from "@/components/NavApp";
import { GerirFichas } from "./GerirFichas";
import { arquivarModelo, atualizarModelo, criarModelo, listarModelos } from "./acoes";

async function Modelos() {
  await connection();
  const modelos = await listarModelos(true);
  return <GerirFichas modelos={modelos} criar={criarModelo} atualizar={atualizarModelo} arquivar={arquivarModelo} />;
}

export default function PaginaFichas() {
  return (
    <>
      <CabecalhoApp />
      <main className="pagina">
        <h1 className="titulo-pagina">Fichas de avaliação</h1>
        <p className="saudacao">
          Monte as suas fichas (medidas, anamnese, o que você registra) e preencha por paciente. Mudar uma ficha não altera as já preenchidas.
        </p>
        <Suspense fallback={<p className="vazio">Carregando…</p>}>
          <Modelos />
        </Suspense>
      </main>
      <NavApp ativa="mais" />
    </>
  );
}
