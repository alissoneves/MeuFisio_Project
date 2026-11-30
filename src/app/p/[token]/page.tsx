import { Suspense } from "react";
import { Logo } from "@/components/Logo";
import { buscarPrograma } from "@/lib/programa-servidor";
import { enviarExecucao } from "./acoes";
import { ProgramaDoDia } from "./ProgramaDoDia";

async function Conteudo({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const dados = await buscarPrograma(token);
  // Link inexistente, expirado ou de programa encerrado: a mesma resposta, sem dados.
  if (!dados) return <p className="grande-aviso">Link inválido ou expirado.</p>;
  if (dados.comecaEm) {
    const [a, m, d] = dados.comecaEm.split("-");
    return (
      <>
        <h1 className="grande-titulo">Olá, {dados.primeiroNome}!</h1>
        <p className="grande-aviso">{`Seu programa começa em ${d}/${m}/${a}. Volte nessa data.`}</p>
      </>
    );
  }
  if (!dados.diaDeTreino) {
    return (
      <>
        <h1 className="grande-titulo">Olá, {dados.primeiroNome}!</h1>
        <p className="grande-aviso">Hoje é dia de descanso. Volte no próximo dia de exercícios.</p>
      </>
    );
  }
  return (
    <ProgramaDoDia
      token={token}
      primeiroNome={dados.primeiroNome}
      nomePrograma={dados.nome}
      itens={dados.itens}
      inicial={dados.registroHoje}
      enviar={enviarExecucao}
    />
  );
}

/** Página pública (sem login): só o primeiro nome, os exercícios do dia e o vídeo. */
export default function PaginaPrograma({ params }: { params: Promise<{ token: string }> }) {
  return (
    <main className="pagina pagina-publica">
      <Logo tamanho={30} />
      <Suspense fallback={<p className="vazio">Carregando…</p>}>
        <Conteudo params={params} />
      </Suspense>
    </main>
  );
}
