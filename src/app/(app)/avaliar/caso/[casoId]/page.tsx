import { Suspense } from "react";
import { TelaAvaliacao } from "./TelaAvaliacao";

async function Conteudo({ params }: { params: Promise<{ casoId: string }> }) {
  const { casoId } = await params;
  return <TelaAvaliacao casoId={casoId} />;
}

export default function AvaliacaoPage({ params }: { params: Promise<{ casoId: string }> }) {
  return (
    <Suspense>
      <Conteudo params={params} />
    </Suspense>
  );
}
