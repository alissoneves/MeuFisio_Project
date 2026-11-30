import { connection } from "next/server";
import { Suspense } from "react";
import { CabecalhoApp } from "@/components/CabecalhoApp";
import { NavApp } from "@/components/NavApp";
import { dataCurta } from "@/lib/datas";
import { exigirOrganizacao } from "@/lib/organizacao";
import { rotulos } from "@/lib/segmento";
import { criarClienteServidor } from "@/lib/supabase/servidor";
import { TelaHoje } from "./TelaHoje";

async function ConteudoHoje() {
  await connection(); // data, usuário e contagens: só na requisição
  const org = await exigirOrganizacao();
  const supabase = await criarClienteServidor();
  const { count } = await supabase
    .from("pacientes")
    .select("id", { count: "exact", head: true })
    .eq("ativo", true);
  return (
    <TelaHoje
      dataTexto={dataCurta(new Date())}
      nomeOrg={org.nome}
      pessoa={rotulos(org.segmento).pessoa}
      totalPessoas={count ?? 0}
    />
  );
}

export default function PaginaHoje() {
  return (
    <>
      <CabecalhoApp />
      <main className="pagina">
        <Suspense fallback={<p className="vazio">Carregando…</p>}>
          <ConteudoHoje />
        </Suspense>
      </main>
      <NavApp ativa="hoje" />
    </>
  );
}
