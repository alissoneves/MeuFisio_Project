import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { CabecalhoApp } from "@/components/CabecalhoApp";
import { NavApp } from "@/components/NavApp";
import { exigirOrganizacao } from "@/lib/organizacao";
import { criarTurma } from "../acoes";
import { FormTurma } from "../FormTurma";

async function Formulario() {
  await connection();
  const org = await exigirOrganizacao();
  if (org.segmento !== "pilates") notFound();
  return (
    <>
      <h1 className="titulo-pagina">Nova turma</h1>
      <FormTurma acao={criarTurma} />
    </>
  );
}

export default function PaginaNovaTurma() {
  return (
    <>
      <CabecalhoApp />
      <main className="pagina">
        <Suspense fallback={<p className="vazio">Carregando…</p>}>
          <Formulario />
        </Suspense>
      </main>
      <NavApp ativa="mais" />
    </>
  );
}
