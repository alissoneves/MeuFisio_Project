import { connection } from "next/server";
import { Suspense } from "react";
import { CabecalhoApp } from "@/components/CabecalhoApp";
import { NavApp } from "@/components/NavApp";
import { hojeSP } from "@/lib/agenda";
import { categorias, criarLancamento } from "../acoes";
import { FormLancamento } from "../FormLancamento";

async function Formulario() {
  await connection();
  return (
    <>
      <h1 className="titulo-pagina">Novo lançamento</h1>
      <FormLancamento categorias={await categorias()} hoje={hojeSP(new Date())} acao={criarLancamento} />
    </>
  );
}

export default function PaginaNovoLancamento() {
  return (
    <>
      <CabecalhoApp />
      <main className="pagina">
        <Suspense fallback={<p className="vazio">Carregando…</p>}>
          <Formulario />
        </Suspense>
      </main>
      <NavApp ativa="financeiro" />
    </>
  );
}
