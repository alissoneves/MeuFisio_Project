import { connection } from "next/server";
import { Suspense } from "react";
import { CabecalhoApp } from "@/components/CabecalhoApp";
import { NavApp } from "@/components/NavApp";
import { notFound } from "next/navigation";
import { hojeSP } from "@/lib/agenda";
import { venderPacote } from "../../../../financeiro/acoes";
import { obterPaciente } from "../../../acoes";
import { FormPacote } from "./FormPacote";

async function Conteudo({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  const { id } = await params;
  const paciente = await obterPaciente(id);
  if (!paciente) notFound();
  return (
    <>
      <h1 className="titulo-pagina">Vender pacote para {paciente.nome}</h1>
      <FormPacote hoje={hojeSP(new Date())} acao={venderPacote.bind(null, id)} />
    </>
  );
}

export default function PaginaVenderPacote({ params }: { params: Promise<{ id: string }> }) {
  return (
    <>
      <CabecalhoApp />
      <main className="pagina">
        <Suspense fallback={<p className="vazio">Carregando…</p>}>
          <Conteudo params={params} />
        </Suspense>
      </main>
      <NavApp ativa="pacientes" />
    </>
  );
}
