import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { CabecalhoApp } from "@/components/CabecalhoApp";
import { NavApp } from "@/components/NavApp";
import { exigirOrganizacao } from "@/lib/organizacao";
import { aulasComVaga, marcarReposicao, obterAtendimento } from "../../acoes";
import { EscolherReposicao } from "./EscolherReposicao";

async function Conteudo({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  const { id } = await params;
  const org = await exigirOrganizacao();
  if (org.segmento !== "pilates") notFound();
  const a = await obterAtendimento(id);
  if (!a || !a.turma_id || !["faltou", "cancelado"].includes(a.status)) notFound();
  const aulas = (await aulasComVaga(id)).map((x) => ({ ...x, inicio: x.inicio.toISOString() }));

  return (
    <>
      <h1 className="titulo-pagina">Reposição de {a.paciente.nome}</h1>
      <p className="vazio">Escolha uma aula de outra turma com vaga.</p>
      <EscolherReposicao origemId={id} aulas={aulas} marcar={marcarReposicao} />
      <Link className="botao-secundario" href={`/agenda/${id}`}>
        Voltar para a aula
      </Link>
    </>
  );
}

export default function PaginaReposicao({ params }: { params: Promise<{ id: string }> }) {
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
