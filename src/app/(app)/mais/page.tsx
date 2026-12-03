import { connection } from "next/server";
import Link from "next/link";
import { Suspense } from "react";
import { CabecalhoApp } from "@/components/CabecalhoApp";
import { EmBreve } from "@/components/EmBreve";
import { NavApp } from "@/components/NavApp";
import { BotaoSair } from "../perfil/BotaoSair";
import { exigirOrganizacao } from "@/lib/organizacao";
import { usuarioComPapel } from "@/lib/papel";

const EM_BREVE = ["Relatórios"];

async function LinkTurmas() {
  await connection(); // segmento da organização: só na requisição
  const org = await exigirOrganizacao();
  if (org.segmento !== "pilates") return null;
  return (
    <li>
      <Link href="/turmas">Turmas</Link>
    </li>
  );
}

async function Administracao() {
  await connection(); // papel do usuário: só na requisição
  const u = await usuarioComPapel();
  const links = [
    ...(u?.papel === "admin" ? [{ href: "/admin/convites", rotulo: "Convites" }] : []),
    ...(u?.papel === "admin" ? [{ href: "/admin/liberacoes", rotulo: "Liberações" }] : []),
    ...(u?.papel === "admin" || u?.papel === "revisor" ? [{ href: "/admin/revisao", rotulo: "Revisão" }] : []),
  ];
  if (links.length === 0) return null;
  return (
    <section className="cartao" aria-label="Administração">
      <h2 className="rotulo-secao">Administração</h2>
      <ul className="lista-links">
        {links.map((l) => (
          <li key={l.href}>
            <Link href={l.href}>{l.rotulo}</Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

export default function PaginaMais() {
  return (
    <>
      <CabecalhoApp />
      <main className="pagina">
        <h1 className="titulo-pagina">Mais</h1>
        <section className="cartao">
          <ul className="lista-links">
            {EM_BREVE.map((nome) => (
              <li key={nome} style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <span>{nome}</span>
                <EmBreve />
              </li>
            ))}
            <li>
              <Link href="/financeiro">Financeiro</Link>
            </li>
            <li>
              <Link href="/exercicios">Exercícios</Link>
            </li>
            <Suspense fallback={null}>
              <LinkTurmas />
            </Suspense>
            <li>
              <Link href="/mais/fichas">Fichas de avaliação</Link>
            </li>
            <li>
              <Link href="/mais/mensagens">Mensagens do WhatsApp</Link>
            </li>
            <li>
              <Link href="/perfil">Perfil e tema</Link>
            </li>
          </ul>
        </section>
        <section className="cartao campos" aria-label="Conta">
          <BotaoSair />
        </section>
        <Suspense fallback={null}>
          <Administracao />
        </Suspense>
      </main>
      <NavApp ativa="mais" />
    </>
  );
}
