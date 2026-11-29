import Link from "next/link";
import type { Diagnostico } from "@/conteudo/schema";
import { SeloRevisao } from "./SeloRevisao";
import { rotaNovaAvaliacao } from "@/lib/rotas";

/** Diagnósticos para iniciar uma avaliação (`/avaliar/nova?diagnostico=<id>`). */
export function ListaDiagnosticos({
  diagnosticos,
  hashes,
}: {
  diagnosticos: Diagnostico[];
  hashes: Record<string, string>;
}) {
  return (
    <ul className="lista-diagnosticos">
      {diagnosticos.map((d) => (
        <li key={d.id}>
          <Link href={rotaNovaAvaliacao(d.id)} className="dx">
            <span>{d.nome}</span>
            <span aria-hidden="true">›</span>
          </Link>
          <SeloRevisao item={`diagnostico:${d.id}`} hash={hashes[`diagnostico:${d.id}`]} />
        </li>
      ))}
    </ul>
  );
}
