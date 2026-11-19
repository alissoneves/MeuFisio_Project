import { connection } from "next/server";
import { Suspense } from "react";
import { criarClienteServidor } from "@/lib/supabase/servidor";
import { Inicio, Saudacao } from "./Inicio";

async function SaudacaoUsuario() {
  await connection(); // dados do usuário: só na requisição (lê relógio/cookies)
  const supabase = await criarClienteServidor();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return <Saudacao nome={null} />;
  const { data: perfil } = await supabase
    .from("perfis")
    .select("nome_exibicao")
    .eq("id", data.user.id)
    .maybeSingle();
  return <Saudacao nome={(perfil?.nome_exibicao as string | null | undefined)?.trim() || null} />;
}

export default function PaginaInicial() {
  return (
    <Inicio
      saudacao={
        <Suspense fallback={<Saudacao nome={null} />}>
          <SaudacaoUsuario />
        </Suspense>
      }
    />
  );
}
