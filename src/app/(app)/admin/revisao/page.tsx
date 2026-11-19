import { connection } from "next/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { CabecalhoApp } from "@/components/CabecalhoApp";
import { NavInferior } from "@/components/NavInferior";
import { usuarioComPapel } from "@/lib/papel";
import { criarClienteServidor } from "@/lib/supabase/servidor";
import { PainelRevisao } from "./PainelRevisao";

async function Conteudo() {
  await connection(); // dados do usuário: só na requisição (lê relógio/cookies)
  const u = await usuarioComPapel();
  if (!u || (u.papel !== "revisor" && u.papel !== "admin")) notFound(); // não revela que a tela existe
  const supabase = await criarClienteServidor();
  const { data } = await supabase.from("videos").select("teste_id, youtube_id");
  const videos = Object.fromEntries(
    ((data ?? []) as { teste_id: string; youtube_id: string }[]).map((v) => [v.teste_id, v.youtube_id]),
  );
  return <PainelRevisao videos={videos} />;
}

export default function RevisaoPage() {
  return (
    <>
      <CabecalhoApp />
      <main className="pagina">
        <h1 className="titulo-pagina">Revisão do conteúdo</h1>
        <Suspense fallback={<p className="vazio">Carregando…</p>}>
          <Conteudo />
        </Suspense>
      </main>
      <NavInferior ativa="perfil" />
    </>
  );
}
