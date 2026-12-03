import { somarDias } from "@/lib/agenda";
import { valorEmReais } from "@/lib/whatsapp";

type Semana = { inicio: string; realizado: number; previsto: number };

const diaMes = (d: string) => d.slice(8, 10) + "/" + d.slice(5, 7);

/**
 * Fluxo de caixa por semana: o que já entrou menos o que saiu, e o que se espera receber.
 * É uma tabela (leitores de tela leem direto); as barras dentro das células só reforçam a leitura.
 */
export function FluxoSemanal({ semanas }: { semanas: Semana[] }) {
  if (semanas.length === 0 || semanas.every((s) => s.realizado === 0 && s.previsto === 0)) {
    return <p className="vazio">Sem movimento neste mês.</p>;
  }
  const maior = Math.max(...semanas.flatMap((s) => [Math.abs(s.realizado), s.previsto]), 1);
  const largura = (v: number) => `${Math.round((Math.abs(v) / maior) * 100)}%`;
  return (
    <div className="cartao">
      <table className="fluxo-semanal">
        <caption className="rotulo-secao">Fluxo de caixa por semana</caption>
        <thead>
          <tr>
            <th scope="col">Semana</th>
            <th scope="col">Realizado</th>
            <th scope="col">Previsto</th>
          </tr>
        </thead>
        <tbody>
          {semanas.map((s) => (
            <tr key={s.inicio}>
              <th scope="row">{`${diaMes(s.inicio)} a ${diaMes(somarDias(s.inicio, 6))}`}</th>
              <td>
                <span className={`barra-fluxo realizado${s.realizado < 0 ? " negativo" : ""}`} style={{ width: largura(s.realizado) }} aria-hidden="true" />
                <span>{valorEmReais(s.realizado)}</span>
              </td>
              <td>
                <span className="barra-fluxo previsto" style={{ width: largura(s.previsto) }} aria-hidden="true" />
                <span>{valorEmReais(s.previsto)}</span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
