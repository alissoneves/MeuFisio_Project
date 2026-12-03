import type { StatusEtapa } from "@/motor/avaliacao";
import { Icone } from "./icones/Icone";

type Props = {
  etapas: { id: string; titulo: string; status: StatusEtapa }[];
  abertaId: string | null;
  aoAbrir(id: string): void;
};

const TEXTO_STATUS: Record<StatusEtapa, string> = { feita: "feita", atual: "atual", pendente: "pendente" };

/** Roteiro da avaliação: feita (check), atual (destaque), pendente. Toque abre a etapa. */
export function RoteiroEtapas({ etapas, abertaId, aoAbrir }: Props) {
  return (
    <ol className="cartao roteiro" aria-label="Roteiro">
      {etapas.map((e, i) => (
        <li key={e.id}>
          <button
            type="button"
            className={e.id === abertaId ? "etapa aberta" : "etapa"}
            aria-current={e.id === abertaId ? "step" : undefined}
            onClick={() => aoAbrir(e.id)}
          >
            <span className={`dot dot-${e.status}`} aria-hidden="true">
              {e.status === "feita" ? <Icone nome="check" tamanho={12} strokeWidth={3} /> : i + 1}
            </span>
            <span>{e.titulo}</span>
            <span className="sr-only"> ({TEXTO_STATUS[e.status]})</span>
          </button>
        </li>
      ))}
    </ol>
  );
}
