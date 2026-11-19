import { connection } from "next/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { CabecalhoApp } from "@/components/CabecalhoApp";
import { NavInferior } from "@/components/NavInferior";
import { usuarioComPapel } from "@/lib/papel";
import { PainelLiberacoes } from "./PainelLiberacoes";

async function Conteudo() {
  await connection(); // dados do usuário: só na requisição (lê relógio/cookies)
  const u = await usuarioComPapel();
  if (u?.papel !== "admin") notFound();
  return <PainelLiberacoes />;
}

export default function LiberacoesPage() {
  return (
    <>
      <CabecalhoApp />
      <main className="pagina">
        <h1 className="titulo-pagina">Liberações</h1>
        <Suspense fallback={<p className="vazio">Carregando…</p>}>
          <Conteudo />
        </Suspense>
      </main>
      <NavInferior ativa="perfil" />
    </>
  );
}
