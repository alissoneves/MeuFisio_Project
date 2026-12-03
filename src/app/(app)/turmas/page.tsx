import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { CabecalhoApp } from "@/components/CabecalhoApp";
import { NavApp } from "@/components/NavApp";
import { exigirOrganizacao } from "@/lib/organizacao";
import { nomeDiaSemana } from "@/lib/turmas";
import { listarTurmas } from "./acoes";

async function Lista() {
  await connection();
  const org = await exigirOrganizacao();
  if (org.segmento !== "pilates") notFound();
  const turmas = await listarTurmas(true);
  const ativas = turmas.filter((t) => t.ativa);
  const arquivadas = turmas.filter((t) => !t.ativa);

  return (
    <>
      <div className="titulo-linha">
        <h1 className="titulo-pagina">Turmas</h1>
        <Link className="botao-forte" href="/turmas/nova">
          Nova turma
        </Link>
      </div>
      {ativas.length === 0 ? (
        <section className="cartao hoje-vazio">
          <p style={{ margin: 0 }}>Crie sua primeira turma para gerar as aulas do mês.</p>
          <Link className="botao-forte" href="/turmas/nova">
            Criar turma
          </Link>
        </section>
      ) : (
        <ul className="lista-pacientes">
          {ativas.map((t) => (
            <li key={t.id}>
              <Link className="cartao item-lista" href={`/turmas/${t.id}`}>
                <span>
                  <strong>{t.nome}</strong>
                  <br />
                  <small className="vazio">
                    {`${nomeDiaSemana(t.dia_semana)}, ${t.hora} · ${t.alunos_ativos}/${t.capacidade} alunos`}
                  </small>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {arquivadas.length > 0 ? (
        <details className="cartao">
          <summary>Turmas arquivadas ({arquivadas.length})</summary>
          <ul className="lista-links">
            {arquivadas.map((t) => (
              <li key={t.id}>
                <Link href={`/turmas/${t.id}`}>{t.nome}</Link>
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </>
  );
}

export default function PaginaTurmas() {
  return (
    <>
      <CabecalhoApp />
      <main className="pagina">
        <Suspense fallback={<p className="vazio">Carregando…</p>}>
          <Lista />
        </Suspense>
      </main>
      <NavApp ativa="mais" />
    </>
  );
}
