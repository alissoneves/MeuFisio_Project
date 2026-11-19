import { connection } from "next/server";
import Link from "next/link";
import { Suspense } from "react";
import { z } from "zod";
import { CabecalhoApp } from "@/components/CabecalhoApp";
import { NavInferior } from "@/components/NavInferior";
import { obterCaso } from "@/lib/casos/repositorio";
import { Comparacao } from "./Comparacao";

type Busca = Record<string, string | string[] | undefined>;
const um = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? null;

async function ler(id: string | null) {
  return id && z.uuid().safeParse(id).success ? obterCaso(id).catch(() => null) : null;
}

async function Conteudo({ searchParams }: { searchParams: Promise<Busca> }) {
  await connection(); // dados do usuário: só na requisição (lê relógio/cookies)
  const qs = await searchParams;
  const [a, b] = await Promise.all([ler(um(qs.a)), ler(um(qs.b))]);
  const texto = (um(qs.texto) ?? "").trim().slice(0, 1000);
  if (!a || (!b && !texto)) {
    return (
      <>
        <p className="vazio" role="status">
          Não foi possível abrir a comparação.
        </p>
        <Link href="/casos" className="botao-secundario">
          Voltar para Meus casos
        </Link>
      </>
    );
  }
  return <Comparacao a={a} b={b} texto={b ? null : texto} />;
}

export default function CompararPage({ searchParams }: { searchParams: Promise<Busca> }) {
  return (
    <>
      <CabecalhoApp />
      <main className="pagina pagina-larga">
        <h1 className="titulo-pagina">Comparar</h1>
        <Suspense fallback={<p className="vazio">Carregando…</p>}>
          <Conteudo searchParams={searchParams} />
        </Suspense>
      </main>
      <NavInferior ativa="casos" />
    </>
  );
}
