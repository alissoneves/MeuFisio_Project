import { AREAS, type AreaId } from "@/conteudo/schema";
import { EmBreve } from "./EmBreve";
import { Icone, type NomeIcone } from "./icones/Icone";

export const NOMES_AREAS: Record<AreaId, string> = {
  ortopedia: "Ortopedia",
  neurologica: "Neurológica",
  cardiorrespiratoria: "Cardiorrespiratória",
  pelvica: "Pélvica",
  pediatrica: "Pediátrica",
  geriatria: "Geriatria",
};

const ICONES: Record<AreaId, NomeIcone> = {
  ortopedia: "ortopedia",
  neurologica: "neurologica",
  cardiorrespiratoria: "cardiorrespiratoria",
  pelvica: "pelvica",
  pediatrica: "pediatrica",
  geriatria: "geriatria",
};

type Props = {
  selecionada: AreaId | null;
  liberada(area: AreaId): boolean;
  aoEscolher(area: AreaId | null): void;
};

/** As 6 áreas; não liberadas aparecem como "em breve" e não abrem. */
export function SeletorArea({ selecionada, liberada, aoEscolher }: Props) {
  return (
    <div className="seletor-area" role="group" aria-label="Área">
      {AREAS.map((a) => {
        const ok = liberada(a);
        const on = a === selecionada;
        return (
          <button
            key={a}
            type="button"
            className={on ? "area on" : "area"}
            aria-pressed={on}
            aria-disabled={!ok}
            onClick={() => ok && aoEscolher(on ? null : a)}
          >
            <span className="gi" style={{ width: 30, height: 30 }}>
              <Icone nome={ICONES[a]} tamanho={17} />
            </span>
            <span className="area-nome">{NOMES_AREAS[a]}</span>
            {ok ? null : <EmBreve />}
          </button>
        );
      })}
    </div>
  );
}
