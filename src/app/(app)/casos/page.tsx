import { connection } from "next/server";
import { Suspense } from "react";
import { CabecalhoApp } from "@/components/CabecalhoApp";
import { ListaCasos } from "@/components/ListaCasos";
import { NavInferior } from "@/components/NavInferior";
import { listarCasos } from "@/lib/casos/repositorio";

async function Casos() {
  await connection(); // dados do usuário: só na requisição (lê relógio/cookies)
  const casos = await listarCasos().catch(() => null);
  if (casos) return <ListaCasos casos={casos} />;
  // Sem conexão com o servidor: mostra só o que está no aparelho.
  return (
    <>
      <p className="vazio" role="status">
        Não foi possível buscar seus casos no servidor. Mostrando os guardados neste aparelho.
      </p>
      <ListaCasos casos={[]} />
    </>
  );
}

export default function CasosPage() {
  return (
    <>
      <CabecalhoApp />
      <main className="pagina">
        <h1 className="titulo-pagina">Meus casos</h1>
        <Suspense fallback={<p className="vazio">Carregando…</p>}>
          <Casos />
        </Suspense>
      </main>
      <NavInferior ativa="casos" />
    </>
  );
}
