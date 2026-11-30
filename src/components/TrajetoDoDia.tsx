import Link from "next/link";
import { estadoDasParadas, rotuloStatus, type StatusAtendimento } from "@/lib/agenda";

export type Parada = {
  id: string;
  hora: string;
  nome: string;
  status: StatusAtendimento;
  inicio: string;
  duracaoMin: number;
};

/** O dia como um trajeto: uma parada por atendimento, a próxima em destaque. */
export function TrajetoDoDia({ paradas, agoraISO }: { paradas: Parada[]; agoraISO: string }) {
  const estados = estadoDasParadas(
    paradas.map((p) => ({ status: p.status, inicio: new Date(p.inicio), duracaoMin: p.duracaoMin })),
    new Date(agoraISO),
  );
  return (
    <ol className="trajeto" aria-label="Trajeto do dia">
      {paradas.map((p, i) => (
        <li key={p.id} data-estado={estados[i]}>
          <Link href={`/agenda/${p.id}`}>
            <span className="hora">{p.hora}</span>
            <span className="ponto" aria-hidden="true" />
            <span className="nome">
              {p.nome}
              {p.status === "confirmado" || p.status === "faltou" ? (
                <small className={`selo-status selo-${p.status}`}>{rotuloStatus(p.status)}</small>
              ) : null}
            </span>
          </Link>
        </li>
      ))}
    </ol>
  );
}
