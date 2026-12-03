import { connection } from "next/server";
import { Suspense } from "react";
import { CabecalhoApp } from "@/components/CabecalhoApp";
import { NavApp } from "@/components/NavApp";
import Link from "next/link";
import { somar } from "@/lib/financeiro";
import { modelosDaOrganizacao } from "@/lib/modelos-mensagem";
import { valorEmReais } from "@/lib/whatsapp";
import { aReceberPorPaciente, registrarCobranca } from "../acoes";
import { CobrarWhatsApp } from "../CobrarWhatsApp";

async function Conteudo() {
  await connection();
  const [devedores, modelos] = await Promise.all([aReceberPorPaciente(), modelosDaOrganizacao()]);
  const total = somar(devedores.map((d) => d.total));
  return (
    <>
      <h1 className="titulo-pagina">A receber</h1>
      <p className="vazio">{devedores.length === 0 ? "Ninguém deve nada agora." : `${valorEmReais(total)} em aberto`}</p>
      <ul className="lista-lanc">
        {devedores.map((d) => (
          <li key={d.paciente_id}>
            <CobrarWhatsApp devedor={d} modelo={modelos.cobranca} registrar={registrarCobranca} />
          </li>
        ))}
      </ul>
      <Link className="botao-secundario" href="/financeiro">
        Voltar ao financeiro
      </Link>
    </>
  );
}

export default function PaginaAReceber() {
  return (
    <>
      <CabecalhoApp />
      <main className="pagina">
        <Suspense fallback={<p className="vazio">Carregando…</p>}>
          <Conteudo />
        </Suspense>
      </main>
      <NavApp ativa="financeiro" />
    </>
  );
}
