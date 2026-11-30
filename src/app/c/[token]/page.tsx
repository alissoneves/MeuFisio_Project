import { Suspense } from "react";
import { Logo } from "@/components/Logo";
import { dataDoInstante, horaCurta } from "@/lib/agenda";
import { buscarPorToken } from "@/lib/links-servidor";
import { rotulos } from "@/lib/segmento";
import { descreverData } from "@/lib/whatsapp";
import { BotoesConfirmacao } from "./BotoesConfirmacao";

async function Conteudo({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const dados = await buscarPorToken(token);
  // Token inexistente, expirado ou de atendimento que não aceita confirmação: a mesma resposta, sem dados.
  if (!dados) return <p className="grande-aviso">Link inválido ou expirado.</p>;
  const unidade = rotulos(dados.segmento).unidade.singular;
  return (
    <>
      <h1 className="grande-titulo">
        Olá, {dados.primeiroNome}! Confirma sua {unidade} de {descreverData(dataDoInstante(dados.inicio))}, às{" "}
        {horaCurta(dados.inicio)}?
      </h1>
      <p className="saudacao">{dados.profissional}</p>
      <BotoesConfirmacao token={token} jaConfirmado={dados.status === "confirmado"} profissional={dados.profissional} />
    </>
  );
}

/** Página pública (sem login): só o primeiro nome, a data, a hora e o nome do profissional. */
export default function PaginaConfirmacao({ params }: { params: Promise<{ token: string }> }) {
  return (
    <main className="pagina pagina-publica">
      <Logo tamanho={30} />
      <Suspense fallback={<p className="vazio">Carregando…</p>}>
        <Conteudo params={params} />
      </Suspense>
    </main>
  );
}
