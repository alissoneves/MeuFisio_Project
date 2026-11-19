import { connection } from "next/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { CabecalhoApp } from "@/components/CabecalhoApp";
import { NavInferior } from "@/components/NavInferior";
import { usuarioComPapel } from "@/lib/papel";
import { criarClienteAdmin } from "@/lib/supabase/admin";
import { criarClienteServidor } from "@/lib/supabase/servidor";
import { ListaSugestoes, type Sugestao } from "./ListaSugestoes";

async function Conteudo() {
  await connection(); // dados do usuário: só na requisição (lê relógio/cookies)
  const u = await usuarioComPapel();
  if (u?.papel !== "admin") notFound();
  const supabase = await criarClienteServidor();
  // RLS: admin lê todas as sugestões; perfis alheios só via chave de serviço (já checado o papel).
  const { data } = await supabase
    .from("sugestoes")
    .select("id, item, texto, autor, aplicada, criado_em")
    .order("aplicada", { ascending: true })
    .order("criado_em", { ascending: false });
  const linhas = (data ?? []) as { id: string; item: string; texto: string; autor: string; aplicada: boolean; criado_em: string }[];
  const autores = [...new Set(linhas.map((l) => l.autor))];
  const { data: perfis } = autores.length
    ? await criarClienteAdmin().from("perfis").select("id, nome_exibicao").in("id", autores)
    : { data: [] };
  const nomes = new Map(((perfis ?? []) as { id: string; nome_exibicao: string | null }[]).map((p) => [p.id, p.nome_exibicao]));
  const sugestoes: Sugestao[] = linhas.map((l) => ({
    id: l.id,
    item: l.item,
    texto: l.texto,
    autor: nomes.get(l.autor) || `revisor ${l.autor.slice(0, 8)}`,
    aplicada: l.aplicada,
    criadoEm: l.criado_em,
  }));
  return <ListaSugestoes sugestoes={sugestoes} />;
}

export default function SugestoesPage() {
  return (
    <>
      <CabecalhoApp />
      <main className="pagina">
        <h1 className="titulo-pagina">Sugestões de correção</h1>
        <Suspense fallback={<p className="vazio">Carregando…</p>}>
          <Conteudo />
        </Suspense>
      </main>
      <NavInferior ativa="perfil" />
    </>
  );
}
