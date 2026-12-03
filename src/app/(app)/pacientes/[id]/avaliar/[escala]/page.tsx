import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { CabecalhoApp } from "@/components/CabecalhoApp";
import { NavApp } from "@/components/NavApp";
import { obterEscala } from "@/lib/escalas-servidor";
import { obterPaciente } from "../../../acoes";
import { registrarAvaliacao } from "../../../../avaliacoes/acoes";
import { Aplicar } from "./Aplicar";

async function Conteudo({ params }: { params: Promise<{ id: string; escala: string }> }) {
  await connection();
  const { id, escala: escalaId } = await params;
  const [paciente, escala] = await Promise.all([obterPaciente(id), obterEscala(escalaId)]);
  if (!paciente || !escala) notFound();
  return (
    <>
      <h1 className="titulo-pagina">{escala.nome}</h1>
      <p className="saudacao">{paciente.nome}</p>
      <Aplicar pacienteId={id} escala={escala} registrar={registrarAvaliacao} />
    </>
  );
}

export default function PaginaAplicarEscala({ params }: { params: Promise<{ id: string; escala: string }> }) {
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
