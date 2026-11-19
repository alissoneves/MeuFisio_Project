import Link from "next/link";
import type { CasoParecido } from "@/lib/casos/tipos";
import { Icone } from "./icones/Icone";

const DIA = 86_400_000;

export function quandoFoi(criadoEm: string, agora = Date.now()): string {
  const dias = Math.max(0, Math.floor((agora - new Date(criadoEm).getTime()) / DIA));
  if (dias === 0) return "hoje";
  return dias === 1 ? "há 1 dia" : `há ${dias} dias`;
}

type Props = {
  caso: CasoParecido;
  /** Queixa digitada agora (vai para a tela de comparação). */
  texto: string;
  regiaoNome?: string;
  aoNovoCaso: () => void;
};

/** "Você teve um caso parecido há N dias" com Ver caso, Comparar e Novo caso. */
export function CartaoCasoParecido({ caso, texto, regiaoNome, aoNovoCaso }: Props) {
  const lado = caso.lado === "direito" ? " D" : caso.lado === "esquerdo" ? " E" : "";
  const status = caso.status === "confirmado" ? "confirmado" : "em investigação";
  const meta = [
    `Caso #${caso.numero}`,
    regiaoNome ? `${regiaoNome}${lado}` : null,
    caso.hipotese_final ? `${caso.hipotese_final} (${status})` : null,
  ]
    .filter(Boolean)
    .join(" · ");
  const comparar = new URLSearchParams({ a: caso.id, texto });
  return (
    <section className="cartao-parecido" aria-live="polite">
      <div className="cartao-parecido-topo">
        <span className="gi" style={{ width: 30, height: 30 }}>
          <Icone nome="casos" tamanho={16} />
        </span>
        <div>
          <b>Você teve um caso parecido {quandoFoi(caso.criado_em)}</b>
          <small>{meta}</small>
        </div>
      </div>
      <div className="cartao-parecido-botoes">
        <Link className="botao-primario" href={`/casos/${caso.id}`}>
          Ver caso #{caso.numero}
        </Link>
        <Link className="botao-secundario" href={`/casos/comparar?${comparar}`}>
          Comparar
        </Link>
        <button type="button" className="botao-secundario" onClick={aoNovoCaso}>
          Novo caso
        </button>
      </div>
    </section>
  );
}
