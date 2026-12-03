import { dataDoInstante } from "@/lib/agenda";
import type { CampoPreenchido } from "@/lib/fichas";
import { descreverData } from "@/lib/whatsapp";

type Ficha = { id: string; nome_modelo: string; campos: CampoPreenchido[]; criado_em: string };

function mostrarValor(c: CampoPreenchido): string {
  if (c.valor === null) return "—";
  if (typeof c.valor === "boolean") return c.valor ? "Sim" : "Não";
  const texto = typeof c.valor === "number" ? String(c.valor).replace(".", ",") : c.valor;
  return c.unidade ? `${texto} ${c.unidade}` : texto;
}

/** Fichas preenchidas, da mais recente para a mais antiga; cada uma mostra a cópia gravada na hora. */
export function HistoricoFichas({ fichas }: { fichas: Ficha[] }) {
  if (fichas.length === 0) return <p className="vazio">Nenhuma ficha preenchida ainda.</p>;
  return (
    <ul className="lista-links">
      {fichas.map((f) => (
        <li key={f.id} className="campos">
          <strong>{f.nome_modelo}</strong>
          <small className="vazio">{descreverData(dataDoInstante(new Date(f.criado_em)))}</small>
          {f.campos.map((c, i) => (
            <span key={i}>{`${c.rotulo}: ${mostrarValor(c)}`}</span>
          ))}
        </li>
      ))}
    </ul>
  );
}
