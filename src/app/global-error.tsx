"use client";

/** Último recurso: erro no próprio layout. Precisa trazer html e body. */
export default function ErroGlobal({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="pt-BR">
      <body style={{ fontFamily: "system-ui, sans-serif", padding: 24 }}>
        <h1>Algo deu errado</h1>
        <p>Não foi possível abrir o MeuFisio agora. Confira a internet e tente de novo.</p>
        <button type="button" onClick={() => reset()} style={{ padding: "10px 16px", fontSize: 16 }}>
          Tentar de novo
        </button>
      </body>
    </html>
  );
}
