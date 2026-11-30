import { connection } from "next/server";
import { Suspense } from "react";
import { CabecalhoApp } from "@/components/CabecalhoApp";
import { NavApp } from "@/components/NavApp";
import { exigirOrganizacao } from "@/lib/organizacao";
import { rotulos } from "@/lib/segmento";
import { criarPaciente } from "../acoes";
import { FormPaciente } from "../FormPaciente";

async function Formulario() {
  await connection();
  const org = await exigirOrganizacao();
  return (
    <>
      <h1 className="titulo-pagina">Novo {rotulos(org.segmento).pessoa.singular}</h1>
      <FormPaciente segmento={org.segmento} acao={criarPaciente} />
    </>
  );
}

export default function PaginaNovoPaciente() {
  return (
    <>
      <CabecalhoApp />
      <main className="pagina">
        <Suspense fallback={<p className="vazio">Carregando…</p>}>
          <Formulario />
        </Suspense>
      </main>
      <NavApp ativa="pacientes" />
    </>
  );
}
