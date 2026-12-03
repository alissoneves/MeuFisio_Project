import { Suspense } from "react";
import { connection } from "next/server";
import { CabecalhoAuth } from "@/components/CabecalhoAuth";
import { criarClienteAdmin } from "@/lib/supabase/admin";
import { FormCadastrar } from "./FormCadastrar";

async function Formulario() {
  await connection();
  let cadastroPublico = false;
  try {
    const { data } = await criarClienteAdmin()
      .from("config_app")
      .select("valor")
      .eq("chave", "cadastro_publico")
      .maybeSingle();
    cadastroPublico = data?.valor === true;
  } catch {
    // Sem acesso à configuração: mantém o campo de convite visível.
  }
  return <FormCadastrar cadastroPublico={cadastroPublico} />;
}

export default function CadastrarPage() {
  return (
    <>
      <CabecalhoAuth />
      <main>
        <Suspense>
          <Formulario />
        </Suspense>
      </main>
    </>
  );
}
