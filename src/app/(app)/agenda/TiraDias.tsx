import Link from "next/link";

const INICIAIS = ["S", "T", "Q", "Q", "S", "S", "D"]; // segunda a domingo

/** Os 7 dias da semana, com pontinhos pela quantidade de atendimentos e o dia escolhido em destaque. */
export function TiraDias({
  dias,
  selecionada,
  contagem,
  visao,
}: {
  dias: string[];
  selecionada: string;
  contagem: Record<string, number>;
  visao: "dia" | "semana" | "mes";
}) {
  return (
    <nav className="tira-dias" aria-label="Dias da semana">
      {dias.map((dia, i) => {
        const on = dia === selecionada;
        const n = contagem[dia] ?? 0;
        return (
          <Link
            key={dia}
            href={`/agenda?d=${dia}&v=${visao === "mes" ? "dia" : visao}`}
            className={on ? "on" : undefined}
            aria-current={on ? "date" : undefined}
            aria-label={`${dia.slice(8)}, ${n} atendimento${n === 1 ? "" : "s"}`}
          >
            <span>{INICIAIS[i]}</span>
            <b>{Number(dia.slice(8))}</b>
            <span className="pontos" aria-hidden="true">
              {Array.from({ length: Math.min(n, 4) }, (_, k) => (
                <i key={k} />
              ))}
            </span>
          </Link>
        );
      })}
    </nav>
  );
}
