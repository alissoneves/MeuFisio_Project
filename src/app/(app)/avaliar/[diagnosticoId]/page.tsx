import { Suspense } from "react";
import { NovaAvaliacao } from "./NovaAvaliacao";

type Props = {
  params: Promise<{ diagnosticoId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

async function Conteudo({ params, searchParams }: Props) {
  const [{ diagnosticoId }, qs] = await Promise.all([params, searchParams]);
  const texto = Array.isArray(qs.texto) ? qs.texto[0] : qs.texto;
  return <NovaAvaliacao diagnosticoId={diagnosticoId} texto={texto ?? ""} />;
}

export default function NovaAvaliacaoPage(props: Props) {
  return (
    <Suspense>
      <Conteudo {...props} />
    </Suspense>
  );
}
