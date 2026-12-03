"use client";

import Link from "next/link";
import { useEffect } from "react";

/** Erro inesperado numa tela: mensagem em português, sem detalhes técnicos, com saída. */
export default function ErroDaPagina({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <main className="pagina">
      <h1 className="titulo-pagina">Algo deu errado</h1>
      <p className="vazio">Não foi possível carregar esta tela. Confira a internet e tente de novo.</p>
      <div className="acoes-linha">
        <button type="button" className="botao-forte" onClick={() => reset()}>
          Tentar de novo
        </button>
        <Link className="botao-secundario" href="/">
          Voltar ao início
        </Link>
      </div>
    </main>
  );
}
