import { valorEmReais } from "@/lib/whatsapp";

/** O que a sessão realizada gerou no financeiro (nada quando não há valor nem pacote). */
export function LinhaFinanceira({ lancamento, pacote }: { lancamento: number | null; pacote: string | null }) {
  if (lancamento === null && pacote === null) return null;
  return (
    <p className="vazio">
      {pacote !== null ? `Baixou 1 sessão do pacote ${pacote}` : `Lançado a receber: ${valorEmReais(lancamento as number)}`}
    </p>
  );
}
