import { connection } from "next/server";
import Link from "next/link";
import { Suspense } from "react";
import { CabecalhoApp } from "@/components/CabecalhoApp";
import { NavInferior } from "@/components/NavInferior";
import { TemaToggle } from "@/components/TemaToggle";
import { criarClienteServidor } from "@/lib/supabase/servidor";
import { BotaoSair } from "./BotaoSair";

const PLANOS: Record<string, string> = { gratuito: "Gratuito" };

async function DadosPerfil() {
  await connection(); // dados do usuário: só na requisição (lê relógio/cookies)
  const supabase = await criarClienteServidor();
  const { data } = await supabase.auth.getUser();
  const { data: perfil } = data.user
    ? await supabase.from("perfis").select("plano, papel").eq("id", data.user.id).maybeSingle()
    : { data: null };
  const papel = (perfil?.papel as string | undefined) ?? "estudante";
  const plano = (perfil?.plano as string | undefined) ?? "gratuito";
  const links = [
    ...(papel === "admin" ? [{ href: "/admin/convites", rotulo: "Convites" }] : []),
    ...(papel === "admin" ? [{ href: "/admin/liberacoes", rotulo: "Liberações" }] : []),
    ...(papel === "admin" || papel === "revisor" ? [{ href: "/admin/revisao", rotulo: "Revisão" }] : []),
  ];

  return (
    <>
      <dl className="cartao lista-dados">
        <div>
          <dt>E-mail</dt>
          <dd>{data.user?.email ?? "—"}</dd>
        </div>
        <div>
          <dt>Plano</dt>
          <dd>{PLANOS[plano] ?? plano}</dd>
        </div>
        <div>
          <dt>Tema</dt>
          <dd>
            <TemaToggle />
          </dd>
        </div>
      </dl>

      {links.length > 0 ? (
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
      ) : null}

      <p className="links-legais">
        <Link href="/termos">Termos de uso</Link> · <Link href="/privacidade">Privacidade</Link>
      </p>
      <BotaoSair />
    </>
  );
}

export default function PaginaPerfil() {
  return (
    <>
      <CabecalhoApp />
      <main className="pagina">
        <h1 className="titulo-pagina">Perfil</h1>
        <Suspense fallback={<p className="vazio">Carregando…</p>}>
          <DadosPerfil />
        </Suspense>
      </main>
      <NavInferior ativa="perfil" />
    </>
  );
}
