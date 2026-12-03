import { Suspense } from "react";
import { Logo } from "@/components/Logo";
import { buscarQuestionario } from "@/lib/questionario-servidor";
import { Questionario } from "./Questionario";

async function Conteudo({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const dados = await buscarQuestionario(token);
  // Link inexistente, expirado ou já respondido: a mesma resposta, sem dados.
  if (!dados) return <p className="grande-aviso">Link inválido ou expirado.</p>;
  return <Questionario token={token} primeiroNome={dados.primeiroNome} escala={dados.escala} />;
}

/** Página pública (sem login): só o primeiro nome e as perguntas da escala. */
export default function PaginaQuestionario({ params }: { params: Promise<{ token: string }> }) {
  return (
    <main className="pagina pagina-publica">
      <Logo tamanho={30} />
      <Suspense fallback={<p className="vazio">Carregando…</p>}>
        <Conteudo params={params} />
      </Suspense>
    </main>
  );
}
