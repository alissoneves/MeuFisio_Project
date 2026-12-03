import Link from "next/link";
import { Suspense } from "react";
import { CabecalhoApp } from "@/components/CabecalhoApp";
import { NavApp } from "@/components/NavApp";
import { exigirOrganizacao } from "@/lib/organizacao";
import { formatarTelefone, iniciais } from "@/lib/pacientes";
import { capitalizar, rotulos } from "@/lib/segmento";
import { buscarPacientes } from "./acoes";
import { BuscaPacientes } from "./BuscaPacientes";

type Busca = { q?: string | string[]; arquivados?: string | string[] };

async function Lista({ searchParams }: { searchParams: Promise<Busca> }) {
  const { q: bruto, arquivados: arq } = await searchParams;
  const q = typeof bruto === "string" ? bruto : "";
  const arquivados = arq === "1";
  const org = await exigirOrganizacao();
  const { pessoa } = rotulos(org.segmento);
  const itens = await buscarPacientes(q, arquivados);
  const alternar = [q.trim() ? `q=${encodeURIComponent(q.trim())}` : "", arquivados ? "" : "arquivados=1"].filter(Boolean);

  return (
    <>
      <div className="titulo-linha">
        <h1 className="titulo-pagina">{capitalizar(pessoa.plural)}</h1>
        <Link className="botao-forte" href="/pacientes/novo">
          Novo {pessoa.singular}
        </Link>
      </div>
      <BuscaPacientes valorInicial={q} rotulo={pessoa.singular} arquivados={arquivados} />
      <Link className="botao-secundario" href={alternar.length ? `/pacientes?${alternar.join("&")}` : "/pacientes"}>
        {arquivados ? "Ocultar arquivados" : "Mostrar arquivados"}
      </Link>
      {itens.length === 0 ? (
        <section className="cartao hoje-vazio">
          <p style={{ margin: 0 }}>
            {q.trim() ? `Nenhum ${pessoa.singular} encontrado para "${q.trim()}".` : `Cadastre seu primeiro ${pessoa.singular}.`}
          </p>
          <Link className="botao-forte" href="/pacientes/novo">
            Cadastrar {pessoa.singular}
          </Link>
        </section>
      ) : (
        <ul className="lista-pacientes">
          {itens.map((p) => (
            <li key={p.id}>
              <Link className="cartao item-lista" href={`/pacientes/${p.id}`}>
                <span className="avatar-iniciais">{iniciais(p.nome)}</span>
                <span>
                  <strong>{p.nome}</strong>{p.ativo ? null : <span className="em-breve" style={{ marginLeft: 8 }}>arquivado</span>}
                  <br />
                  <small className="vazio">{[p.bairro, formatarTelefone(p.telefone)].filter(Boolean).join(" · ")}</small>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

export default function PaginaPacientes({ searchParams }: { searchParams: Promise<Busca> }) {
  return (
    <>
      <CabecalhoApp />
      <main className="pagina">
        <Suspense fallback={<p className="vazio">Carregando…</p>}>
          <Lista searchParams={searchParams} />
        </Suspense>
      </main>
      <NavApp ativa="pacientes" />
    </>
  );
}
