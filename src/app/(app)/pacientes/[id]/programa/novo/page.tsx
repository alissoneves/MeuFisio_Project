import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { CabecalhoApp } from "@/components/CabecalhoApp";
import { NavApp } from "@/components/NavApp";
import { hojeSP } from "@/lib/agenda";
import { criarPrograma, listarExercicios } from "../../../../exercicios/acoes";
import { obterPaciente } from "../../../acoes";
import { NovoPrograma } from "./NovoPrograma";

async function Conteudo({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  const { id } = await params;
  const [paciente, exercicios] = await Promise.all([obterPaciente(id), listarExercicios()]);
  if (!paciente) notFound();
  return (
    <>
      <h1 className="titulo-pagina">Novo programa</h1>
      <p className="saudacao">{paciente.nome}</p>
      <NovoPrograma pacienteId={id} hoje={hojeSP(new Date())} exercicios={exercicios} criar={criarPrograma} />
    </>
  );
}

export default function PaginaNovoPrograma({ params }: { params: Promise<{ id: string }> }) {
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
