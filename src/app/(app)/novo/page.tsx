import { connection } from "next/server";
import Link from "next/link";
import { Suspense } from "react";
import { CabecalhoApp } from "@/components/CabecalhoApp";
import { EmBreve } from "@/components/EmBreve";
import { NavApp } from "@/components/NavApp";
import { organizacaoAtual } from "@/lib/organizacao";
import { rotulos } from "@/lib/segmento";

async function Opcoes() {
  await connection(); // o rótulo depende do segmento da organização
  const org = await organizacaoAtual();
  const pessoa = org ? rotulos(org.segmento).pessoa.singular : "paciente";
  return (
    <section className="cartao">
      <ul className="lista-links">
        <li>
          <Link href="/pacientes/novo">Novo {pessoa}</Link>
        </li>
        <li>
          <Link href="/agenda/novo">Novo atendimento</Link>
        </li>
        {["Lançamento", "Ditar evolução"].map((nome) => (
          <li key={nome} style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span>{nome}</span>
            <EmBreve />
          </li>
        ))}
      </ul>
    </section>
  );
}

export default function PaginaNovo() {
  return (
    <>
      <CabecalhoApp />
      <main className="pagina">
        <h1 className="titulo-pagina">O que você quer adicionar?</h1>
        <Suspense fallback={<p className="vazio">Carregando…</p>}>
          <Opcoes />
        </Suspense>
      </main>
      <NavApp />
    </>
  );
}
