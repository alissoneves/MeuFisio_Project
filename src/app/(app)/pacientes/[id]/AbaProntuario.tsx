import Link from "next/link";
import { dataDoInstante } from "@/lib/agenda";
import { descreverData } from "@/lib/whatsapp";
import type { EvolucaoResumo } from "../../prontuario/acoes";

/** Evoluções do paciente, da mais recente para a mais antiga. */
export function AbaProntuario({ evolucoes }: { evolucoes: EvolucaoResumo[] }) {
  if (evolucoes.length === 0) {
    return <p className="vazio">Nenhuma evolução registrada ainda. Registre pelo atendimento.</p>;
  }
  return (
    <ul className="lista-pacientes">
      {evolucoes.map((e) => {
        const quando = descreverData(dataDoInstante(new Date(e.atendimentos?.inicio ?? e.criado_em)));
        const detalhes = [e.dor != null ? `Dor ${e.dor}/10` : null, e.condutas.length ? e.condutas.join(", ") : null]
          .filter(Boolean)
          .join(" · ");
        return (
          <li key={e.id}>
            <Link className="cartao item-lista" href={`/agenda/${e.atendimento_id}/evolucao`}>
              <span>
                <strong>{quando}</strong>
                <span className="em-breve" style={{ marginLeft: 8 }}>
                  {e.assinada_em ? "Assinada" : "Rascunho"}
                </span>
                {e.origem === "ia" ? (
                  <span className="em-breve" style={{ marginLeft: 8 }}>
                    Organizada com IA
                  </span>
                ) : null}
                {detalhes ? (
                  <>
                    <br />
                    <small className="vazio">{detalhes}</small>
                  </>
                ) : null}
                {e.subjetivo ? (
                  <>
                    <br />
                    <small>{e.subjetivo.length > 120 ? `${e.subjetivo.slice(0, 120)}…` : e.subjetivo}</small>
                  </>
                ) : null}
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
