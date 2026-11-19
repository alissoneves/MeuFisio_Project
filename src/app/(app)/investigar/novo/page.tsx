import { Suspense } from "react";
import { NovaInvestigacao } from "./NovaInvestigacao";

type Busca = Record<string, string | string[] | undefined>;
const um = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? null;

async function Conteudo({ searchParams }: { searchParams: Promise<Busca> }) {
  const qs = await searchParams;
  return <NovaInvestigacao texto={um(qs.texto) ?? ""} regiao={um(qs.regiao)} lado={um(qs.lado)} />;
}

export default function NovaInvestigacaoPage({ searchParams }: { searchParams: Promise<Busca> }) {
  return (
    <Suspense>
      <Conteudo searchParams={searchParams} />
    </Suspense>
  );
}
