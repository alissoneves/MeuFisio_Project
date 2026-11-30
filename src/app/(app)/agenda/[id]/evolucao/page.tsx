import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { CabecalhoApp } from "@/components/CabecalhoApp";
import { NavApp } from "@/components/NavApp";
import { adicionarAdendo, assinarEvolucao, obterEvolucao, salvarEvolucao } from "../../../prontuario/acoes";
import { obterAtendimento } from "../../acoes";
import { FormEvolucao } from "./FormEvolucao";

async function Conteudo({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  const { id } = await params;
  const a = await obterAtendimento(id);
  if (!a) notFound();
  const evolucao = await obterEvolucao(id);
  // Atendimento cancelado depois de ter evolução continua abrindo o registro; sem evolução não há o que escrever.
  if (a.status === "cancelado" && !evolucao) notFound();

  return (
    <>
      <h1 className="titulo-pagina">Evolução de {a.paciente.nome}</h1>
      <FormEvolucao
        atendimentoId={id}
        evolucao={evolucao}
        salvar={salvarEvolucao}
        assinar={assinarEvolucao}
        adendo={adicionarAdendo}
      />
      <Link className="botao-secundario" href={`/agenda/${id}`}>
        Voltar para o atendimento
      </Link>
    </>
  );
}

export default function PaginaEvolucao({ params }: { params: Promise<{ id: string }> }) {
  return (
    <>
      <CabecalhoApp />
      <main className="pagina">
        <Suspense fallback={<p className="vazio">Carregando…</p>}>
          <Conteudo params={params} />
        </Suspense>
      </main>
      <NavApp ativa="agenda" />
    </>
  );
}
