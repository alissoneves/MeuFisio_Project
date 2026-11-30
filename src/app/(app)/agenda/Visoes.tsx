import Link from "next/link";
import { semanaDe, somarDias } from "@/lib/agenda";
import type { AtendimentoComPaciente } from "@/lib/atendimentos";
import type { Segmento } from "@/lib/segmento";
import { CartaoAtendimento } from "./CartaoAtendimento";

const DIAS_CURTOS = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"];

export function VisaoDia({
  data,
  atendimentos,
  segmento,
}: {
  data: string;
  atendimentos: AtendimentoComPaciente[];
  segmento: Segmento;
}) {
  if (atendimentos.length === 0) {
    return (
      <section className="cartao hoje-vazio">
        <p style={{ margin: 0 }}>Nenhum atendimento neste dia.</p>
        <Link className="botao-forte" href={`/agenda/novo?d=${data}`}>
          Agendar
        </Link>
      </section>
    );
  }
  return (
    <ul className="lista-pacientes">
      {atendimentos.map((a) => (
        <li key={a.id}>
          <CartaoAtendimento a={a} segmento={segmento} />
        </li>
      ))}
    </ul>
  );
}

export function VisaoSemana({
  dias,
  porDia,
  segmento,
  hoje,
}: {
  dias: string[];
  porDia: Record<string, AtendimentoComPaciente[]>;
  segmento: Segmento;
  hoje: string;
}) {
  return (
    <div className="grade-semana">
      {dias.map((dia, i) => (
        <section key={dia} className={dia === hoje ? "coluna-dia hoje" : "coluna-dia"} aria-label={`${DIAS_CURTOS[i]} ${Number(dia.slice(8))}`}>
          <Link href={`/agenda?d=${dia}&v=dia`} className="cabeca-dia">
            <span>{DIAS_CURTOS[i]}</span>
            <b>{Number(dia.slice(8))}</b>
          </Link>
          {(porDia[dia] ?? []).map((a) => (
            <CartaoAtendimento key={a.id} a={a} segmento={segmento} compacto />
          ))}
        </section>
      ))}
    </div>
  );
}

export function VisaoMes({
  primeiro,
  ultimo,
  contagem,
  selecionada,
  hoje,
}: {
  primeiro: string;
  ultimo: string;
  contagem: Record<string, number>;
  selecionada: string;
  hoje: string;
}) {
  const vazios = semanaDe(primeiro).indexOf(primeiro);
  const dias: string[] = [];
  for (let d = primeiro; d <= ultimo; d = somarDias(d, 1)) dias.push(d);
  return (
    <div className="grade-mes" role="grid" aria-label="Mês">
      {DIAS_CURTOS.map((n) => (
        <span key={n} className="cabeca-mes" role="columnheader">
          {n}
        </span>
      ))}
      {Array.from({ length: vazios }, (_, i) => (
        <span key={`v${i}`} />
      ))}
      {dias.map((dia) => {
        const n = contagem[dia] ?? 0;
        const classe = ["dia-mes", dia === selecionada ? "on" : "", dia === hoje ? "hoje" : ""].filter(Boolean).join(" ");
        return (
          <Link key={dia} href={`/agenda?d=${dia}&v=dia`} className={classe} aria-label={`${Number(dia.slice(8))}, ${n} atendimento${n === 1 ? "" : "s"}`}>
            <b>{Number(dia.slice(8))}</b>
            {n > 0 ? <small>{n}</small> : null}
          </Link>
        );
      })}
    </div>
  );
}
