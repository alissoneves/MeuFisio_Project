import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { CabecalhoApp } from "@/components/CabecalhoApp";
import { NavApp } from "@/components/NavApp";
import { listarModelos, preencherFicha } from "../../../../mais/fichas/acoes";
import { obterPaciente } from "../../../acoes";
import { FormFicha } from "./FormFicha";

async function Conteudo({ params }: { params: Promise<{ id: string; modeloId: string }> }) {
  await connection();
  const { id, modeloId } = await params;
  const [paciente, modelos] = await Promise.all([obterPaciente(id), listarModelos()]);
  const modelo = modelos.find((m) => m.id === modeloId);
  if (!paciente || !modelo) notFound();
  return (
    <>
      <h1 className="titulo-pagina">{modelo.nome}</h1>
      <p className="saudacao">{paciente.nome}</p>
      <FormFicha pacienteId={paciente.id} modelo={modelo} preencher={preencherFicha} />
    </>
  );
}

export default function PaginaFicha({ params }: { params: Promise<{ id: string; modeloId: string }> }) {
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
