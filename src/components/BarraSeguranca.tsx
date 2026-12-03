import { Icone } from "./icones/Icone";

/** Critérios de segurança fixos no topo da avaliação. */
export function BarraSeguranca({ itens }: { itens: string[] }) {
  if (itens.length === 0) return null;
  return (
    <div className="barra-seguranca" role="note" aria-label="Segurança">
      <Icone nome="alerta" tamanho={18} />
      <div>
        <b>Interrompa e avise o preceptor se:</b>
        <ul>
          {itens.map((i) => (
            <li key={i}>{i}</li>
          ))}
        </ul>
      </div>
    </div>
  );
}
