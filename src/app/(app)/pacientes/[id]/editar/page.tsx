import { notFound } from "next/navigation";
import { Suspense } from "react";
import { CabecalhoApp } from "@/components/CabecalhoApp";
import { NavApp } from "@/components/NavApp";
import { exigirOrganizacao } from "@/lib/organizacao";
import { atualizarPaciente, obterPaciente } from "../../acoes";
import { FormPaciente } from "../../FormPaciente";

async function Formulario({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const org = await exigirOrganizacao();
  const paciente = await obterPaciente(id);
  if (!paciente) notFound();
  return (
    <>
      <h1 className="titulo-pagina">Editar {paciente.nome}</h1>
      <FormPaciente segmento={org.segmento} inicial={paciente} acao={atualizarPaciente.bind(null, id)} />
    </>
  );
}

export default function PaginaEditarPaciente({ params }: { params: Promise<{ id: string }> }) {
  return (
    <>
      <CabecalhoApp />
      <main className="pagina">
        <Suspense fallback={<p className="vazio">Carregando…</p>}>
          <Formulario params={params} />
        </Suspense>
      </main>
      <NavApp ativa="pacientes" />
    </>
  );
}
