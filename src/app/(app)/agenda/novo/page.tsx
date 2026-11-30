import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { CabecalhoApp } from "@/components/CabecalhoApp";
import { NavApp } from "@/components/NavApp";
import { hojeSP } from "@/lib/agenda";
import { dataValida } from "@/lib/atendimentos";
import { exigirOrganizacao } from "@/lib/organizacao";
import { rotulos } from "@/lib/segmento";
import { pacientesParaAgendar } from "../../pacientes/acoes";
import { criarAtendimento } from "../acoes";
import { FormAtendimento } from "../FormAtendimento";

type Busca = { paciente?: string | string[]; d?: string | string[] };

async function Formulario({ searchParams }: { searchParams: Promise<Busca> }) {
  await connection();
  const { paciente, d } = await searchParams;
  const org = await exigirOrganizacao();
  const { pessoa } = rotulos(org.segmento);
  const pacientes = await pacientesParaAgendar(typeof paciente === "string" ? paciente : undefined);
  if (pacientes.length === 0) {
    return (
      <section className="cartao hoje-vazio">
        <p style={{ margin: 0 }}>Cadastre um {pessoa.singular} antes de agendar.</p>
        <Link className="botao-forte" href="/pacientes/novo">
          Cadastrar {pessoa.singular}
        </Link>
      </section>
    );
  }
  const data = typeof d === "string" && dataValida(d) ? d : hojeSP(new Date());
  const pacienteId = typeof paciente === "string" && pacientes.some((p) => p.id === paciente) ? paciente : undefined;
  return (
    <>
      <h1 className="titulo-pagina">Novo atendimento</h1>
      <FormAtendimento segmento={org.segmento} pacientes={pacientes} inicial={{ paciente_id: pacienteId, data }} acao={criarAtendimento} />
    </>
  );
}

export default function PaginaNovoAtendimento({ searchParams }: { searchParams: Promise<Busca> }) {
  return (
    <>
      <CabecalhoApp />
      <main className="pagina">
        <Suspense fallback={<p className="vazio">Carregando…</p>}>
          <Formulario searchParams={searchParams} />
        </Suspense>
      </main>
      <NavApp ativa="agenda" />
    </>
  );
}
