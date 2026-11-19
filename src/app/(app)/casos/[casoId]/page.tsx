import { connection } from "next/server";
import Link from "next/link";
import { Suspense } from "react";
import { z } from "zod";
import { CabecalhoApp } from "@/components/CabecalhoApp";
import { NavInferior } from "@/components/NavInferior";
import { listarCasos, obterCaso } from "@/lib/casos/repositorio";
import { DetalheCaso } from "./DetalheCaso";

async function Conteudo({ params }: { params: Promise<{ casoId: string }> }) {
  await connection(); // dados do usuário: só na requisição (lê relógio/cookies)
  const { casoId } = await params;
  const caso = z.uuid().safeParse(casoId).success ? await obterCaso(casoId).catch(() => null) : null;
  if (!caso) {
    return (
      <>
        <p className="vazio" role="status">
          Caso não encontrado.
        </p>
        <Link href="/casos" className="botao-secundario">
          Voltar para Meus casos
        </Link>
      </>
    );
  }
  const outros = (await listarCasos().catch(() => []))
    .filter((c) => c.id !== caso.id)
    .map((c) => ({ id: c.id, numero: c.numero, titulo: c.hipoteseFinal || c.queixa || "Caso" }));
  return <DetalheCaso caso={caso} outros={outros} />;
}

export default function CasoPage({ params }: { params: Promise<{ casoId: string }> }) {
  return (
    <>
      <CabecalhoApp />
      <main className="pagina">
        <Suspense fallback={<p className="vazio">Carregando…</p>}>
          <Conteudo params={params} />
        </Suspense>
      </main>
      <NavInferior ativa="casos" />
    </>
  );
}
