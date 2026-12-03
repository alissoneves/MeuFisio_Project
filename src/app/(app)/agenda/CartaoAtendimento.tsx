import Link from "next/link";
import { Icone } from "@/components/icones/Icone";
import { horaCurta, rotuloTipo } from "@/lib/agenda";
import type { AtendimentoComPaciente } from "@/lib/atendimentos";
import type { Segmento } from "@/lib/segmento";
import { primeiroNome } from "@/lib/whatsapp";

/** Cartão de um atendimento; a cor e o traço do lado dizem o status (classes `status-*`). */
export function CartaoAtendimento({
  a,
  segmento,
  compacto = false,
}: {
  a: AtendimentoComPaciente;
  segmento: Segmento;
  compacto?: boolean;
}) {
  return (
    <Link
      href={`/agenda/${a.id}`}
      className={`cartao-atendimento status-${a.status}${compacto ? " compacto" : ""}`}
    >
      <span className="hora">{horaCurta(new Date(a.inicio))}</span>
      <span className="quem">
        <strong>{compacto ? primeiroNome(a.paciente.nome) : a.paciente.nome}</strong>
        {compacto ? null : <small>{rotuloTipo(a.tipo, segmento)}</small>}
        {!compacto && a.remarcacao_pedida_em ? <small className="pedido-remarcar">Pediu para remarcar</small> : null}
      </span>
      {a.status === "realizado" ? <Icone nome="check" tamanho={18} strokeWidth={2.6} /> : null}
    </Link>
  );
}
