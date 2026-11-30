import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { CabecalhoApp } from "@/components/CabecalhoApp";
import { NavApp } from "@/components/NavApp";
import { hojeSP, somarDias } from "@/lib/agenda";
import { obterPaciente } from "../../acoes";
import { FormRelatorio } from "./FormRelatorio";

async function Conteudo({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  const { id } = await params;
  const paciente = await obterPaciente(id);
  if (!paciente) notFound();
  const hoje = hojeSP(new Date());
  return (
    <>
      <h1 className="titulo-pagina">Relatório de evolução</h1>
      <p className="saudacao">{paciente.nome}</p>
      <FormRelatorio pacienteId={id} de={somarDias(hoje, -30)} ate={hoje} />
    </>
  );
}

export default function PaginaRelatorio({ params }: { params: Promise<{ id: string }> }) {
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
