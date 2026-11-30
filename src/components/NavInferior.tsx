import Link from "next/link";
import { Icone, type NomeIcone } from "./icones/Icone";
import { Logo } from "./Logo";

export type AbaNav = "hoje" | "agenda" | "pacientes" | "mais";

type Aba = { id: AbaNav; rotulo: string; href: string; icone: NomeIcone };

/**
 * Navegação principal: Hoje, Agenda, botão "+", Pacientes (ou Alunos) e Mais.
 * No celular é a barra inferior; em telas largas vira a barra lateral esquerda (só CSS, mesmos links).
 */
export function NavInferior({ ativa, rotuloPessoas = "Pacientes" }: { ativa?: AbaNav; rotuloPessoas?: string }) {
  const antes: Aba[] = [
    { id: "hoje", rotulo: "Hoje", href: "/", icone: "hoje" },
    { id: "agenda", rotulo: "Agenda", href: "/agenda", icone: "agenda" },
  ];
  const depois: Aba[] = [
    { id: "pacientes", rotulo: rotuloPessoas, href: "/pacientes", icone: "pacientes" },
    { id: "mais", rotulo: "Mais", href: "/mais", icone: "mais" },
  ];
  const link = (a: Aba) => {
    const on = a.id === ativa;
    return (
      <Link key={a.id} href={a.href} className={on ? "on" : undefined} aria-current={on ? "page" : undefined}>
        <Icone nome={a.icone} tamanho={22} />
        {a.rotulo}
      </Link>
    );
  };
  return (
    <nav className="nav-inferior" aria-label="Navegação principal">
      <div className="nav-marca" aria-hidden="true">
        <Logo tamanho={32} />
      </div>
      {antes.map(link)}
      <Link href="/novo" className="nav-adicionar" aria-label="Adicionar">
        <Icone nome="adicionar" tamanho={26} strokeWidth={2.4} />
        <span className="nav-adicionar-rotulo">Adicionar</span>
      </Link>
      {depois.map(link)}
    </nav>
  );
}
