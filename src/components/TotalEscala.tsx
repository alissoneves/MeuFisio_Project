import type { ResultadoEscala } from "@/motor/escalas";

/** Total da escala sempre visível: "Parcial" enquanto incompleta; faixa quando completa. */
export function TotalEscala({ resultado }: { resultado: ResultadoEscala }) {
  return (
    <div className="total-escala" role="status" aria-label="Total da escala">
      <div>
        {resultado.completo ? null : <span className="total-rotulo">Parcial</span>}
        <b>
          {resultado.total}/{resultado.maximo}
        </b>
      </div>
      {resultado.completo && resultado.faixa ? (
        <span className={`pill-faixa faixa-${resultado.faixa.nivel}`}>{resultado.faixa.interpretacao}</span>
      ) : null}
    </div>
  );
}
