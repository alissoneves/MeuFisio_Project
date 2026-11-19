import Link from "next/link";
import { Icone, type NomeIcone } from "./icones/Icone";

export type AbaNav = "inicio" | "buscar" | "casos" | "perfil";

const ABAS: { id: AbaNav; rotulo: string; href: string; icone: NomeIcone }[] = [
  { id: "inicio", rotulo: "Início", href: "/", icone: "inicio" },
  { id: "buscar", rotulo: "Buscar", href: "/buscar", icone: "buscar" },
  { id: "casos", rotulo: "Casos", href: "/casos", icone: "casos" },
  { id: "perfil", rotulo: "Perfil", href: "/perfil", icone: "perfil" },
];

/** Barra inferior (opção A): aba ativa numa bolha com gradiente que salta da barra. */
export function NavInferior({ ativa }: { ativa?: AbaNav }) {
  return (
    <nav className="nav-inferior" aria-label="Navegação principal">
      {ABAS.map((a) => {
        const on = a.id === ativa;
        return (
          <Link key={a.id} href={a.href} className={on ? "on" : undefined} aria-current={on ? "page" : undefined}>
            {on ? (
              <span className="bolha">
                <Icone nome={a.icone} tamanho={22} />
              </span>
            ) : (
              <Icone nome={a.icone} tamanho={22} />
            )}
            {a.rotulo}
          </Link>
        );
      })}
    </nav>
  );
}
