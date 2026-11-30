import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { CabecalhoApp } from "@/components/CabecalhoApp";
import { NavApp } from "@/components/NavApp";
import { rotuloNivel, rotuloObjetivo } from "@/lib/exercicios";
import { listarExercicios } from "./acoes";

async function Conteudo() {
  await connection();
  const exercicios = await listarExercicios();
  return (
    <>
      <h1 className="titulo-pagina">Exercícios</h1>
      {exercicios.length === 0 ? (
        <p className="vazio">Nenhum exercício cadastrado ainda. Monte a sua biblioteca para prescrever aos pacientes.</p>
      ) : (
        <ul className="lista-pacientes">
          {exercicios.map((e) => (
            <li key={e.id} className="cartao">
              <strong>{e.nome}</strong>
              <br />
              <small className="vazio">
                {[e.regiao, rotuloObjetivo(e.objetivo), rotuloNivel(e.nivel), e.youtube_id ? "com vídeo" : null].filter(Boolean).join(" · ")}
              </small>
            </li>
          ))}
        </ul>
      )}
      <Link className="botao-forte" href="/exercicios/novo">
        Novo exercício
      </Link>
    </>
  );
}

export default function PaginaExercicios() {
  return (
    <>
      <CabecalhoApp />
      <main className="pagina">
        <Suspense fallback={<p className="vazio">Carregando…</p>}>
          <Conteudo />
        </Suspense>
      </main>
      <NavApp ativa="mais" />
    </>
  );
}
