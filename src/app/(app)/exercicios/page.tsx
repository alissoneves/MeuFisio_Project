import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { CabecalhoApp } from "@/components/CabecalhoApp";
import { NavApp } from "@/components/NavApp";
import { buscarPacientes } from "../pacientes/acoes";
import { adicionarAoPaciente, adicionarDoYoutube, buscarNoYoutube, categoriasDaOrganizacao, criarCategoria, definirCategoriaDoExercicio, excluirCategoria, listarBiblioteca, removerDaBiblioteca, renomearCategoria } from "./biblioteca-acoes";
import { CartaoBiblioteca } from "./CartaoBiblioteca";
import { Descobrir } from "./Descobrir";
import { GerirCategorias } from "./GerirCategorias";

type Busca = { aba?: string | string[]; cat?: string | string[] };
const um = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

async function Conteudo({ searchParams }: { searchParams: Promise<Busca> }) {
  await connection();
  const params = await searchParams;
  const aba = um(params.aba) === "descobrir" ? "descobrir" : "biblioteca";
  const categorias = await categoriasDaOrganizacao();
  const todos = await listarBiblioteca(null);
  const semCategoria = todos.filter((e) => !e.categoria_id);
  const pedida = um(params.cat);
  // Descobrir precisa de uma categoria real; a biblioteca aceita "sem" (sem categoria) ou todas.
  const ativa = categorias.find((c) => c.id === pedida);
  const filtroSem = aba === "biblioteca" && pedida === "sem";
  const itens = filtroSem ? semCategoria : ativa ? todos.filter((e) => e.categoria_id === ativa.id) : todos;
  const categoriaDescobrir = ativa ?? categorias[0];
  const href = (a: string, cat?: string) => `/exercicios?aba=${a}${cat ? `&cat=${cat}` : ""}`;

  return (
    <>
      <h1 className="titulo-pagina">Exercícios</h1>
      <nav className="abas-ficha" aria-label="Seções dos exercícios">
        <Link href={href("biblioteca")} className={aba === "biblioteca" ? "on" : undefined} aria-current={aba === "biblioteca" ? "page" : undefined}>
          Minha biblioteca
        </Link>
        <Link href={href("descobrir", categoriaDescobrir?.id)} className={aba === "descobrir" ? "on" : undefined} aria-current={aba === "descobrir" ? "page" : undefined}>
          Descobrir no YouTube
        </Link>
      </nav>

      <div className="chips" role="group" aria-label="Categorias">
        {aba === "biblioteca" ? (
          <Link className={`chip${!ativa && !filtroSem ? " on" : ""}`} href={href("biblioteca")}>
            Todas ({todos.length})
          </Link>
        ) : null}
        {categorias.map((c) => (
          <Link key={c.id} className={`chip${(aba === "descobrir" ? categoriaDescobrir?.id : ativa?.id) === c.id ? " on" : ""}`} href={href(aba, c.id)}>
            {c.nome}
            {aba === "biblioteca" ? ` (${c.total})` : ""}
          </Link>
        ))}
        {aba === "biblioteca" && semCategoria.length > 0 ? (
          <Link className={`chip${filtroSem ? " on" : ""}`} href={href("biblioteca", "sem")}>
            Sem categoria ({semCategoria.length})
          </Link>
        ) : null}
      </div>

      {aba === "descobrir" && categoriaDescobrir ? (
        <Descobrir
          key={categoriaDescobrir.id}
          categoriaId={categoriaDescobrir.id}
          nomeCategoria={categoriaDescobrir.nome}
          buscar={buscarNoYoutube}
          adicionar={adicionarDoYoutube}
          definirCategoria={definirCategoriaDoExercicio}
        />
      ) : null}

      {aba === "biblioteca" ? (
        <>
          {itens.length === 0 ? (
            <p className="vazio">Nada aqui ainda. Use &ldquo;Descobrir no YouTube&rdquo; para guardar vídeos nesta categoria.</p>
          ) : (
            <ul className="lista-pacientes">
              {itens.map((e) => (
                <CartaoBiblioteca key={e.id} item={e} buscarPacientes={buscarPacientes} adicionar={adicionarAoPaciente} remover={removerDaBiblioteca} />
              ))}
            </ul>
          )}
          <GerirCategorias categorias={categorias} criar={criarCategoria} renomear={renomearCategoria} excluir={excluirCategoria} />
          <Link className="botao-secundario" href="/exercicios/novo">
            Novo exercício (por formulário)
          </Link>
        </>
      ) : null}
    </>
  );
}

export default function PaginaExercicios({ searchParams }: { searchParams: Promise<Busca> }) {
  return (
    <>
      <CabecalhoApp />
      <main className="pagina">
        <Suspense fallback={<p className="vazio">Carregando…</p>}>
          <Conteudo searchParams={searchParams} />
        </Suspense>
      </main>
      <NavApp ativa="mais" />
    </>
  );
}
