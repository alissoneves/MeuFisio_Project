import { Suspense } from "react";
import { TelaInvestigacao } from "./TelaInvestigacao";

async function Conteudo({ params }: { params: Promise<{ casoId: string }> }) {
  const { casoId } = await params;
  return <TelaInvestigacao casoId={casoId} />;
}

export default function InvestigarPage({ params }: { params: Promise<{ casoId: string }> }) {
  return (
    <Suspense>
      <Conteudo params={params} />
    </Suspense>
  );
}
