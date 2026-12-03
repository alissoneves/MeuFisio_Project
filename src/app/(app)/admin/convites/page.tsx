import { connection } from "next/server";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { CabecalhoApp } from "@/components/CabecalhoApp";
import { criarClienteAdmin } from "@/lib/supabase/admin";
import { listarConvites } from "./acoes";
import { PainelConvites } from "./PainelConvites";

async function Conteudo() {
  await connection(); // dados do usuário: só na requisição (lê relógio/cookies)
  let convites;
  try {
    convites = await listarConvites();
  } catch {
    notFound(); // não-admin não vê que a tela existe
  }
  const { data } = await criarClienteAdmin()
    .from("config_app")
    .select("valor")
    .eq("chave", "cadastro_publico")
    .maybeSingle();
  return <PainelConvites convites={convites} cadastroPublico={data?.valor === true} />;
}

export default function ConvitesPage() {
  return (
    <>
      <CabecalhoApp />
      <main>
        <Suspense>
          <Conteudo />
        </Suspense>
      </main>
    </>
  );
}
