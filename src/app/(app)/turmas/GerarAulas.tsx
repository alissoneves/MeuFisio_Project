"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

type Props = {
  turmaId: string;
  meses: { valor: string; rotulo: string }[];
  gerar: (turmaId: string, mes: string) => Promise<{ ok: true; criadas: number } | { ok: false; erro: string }>;
};

export function GerarAulas({ turmaId, meses, gerar }: Props) {
  const router = useRouter();
  const [mes, setMes] = useState(meses[0]?.valor ?? "");
  const [aviso, setAviso] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  async function aoGerar() {
    setOcupado(true);
    setAviso(null);
    setErro(null);
    const r = await gerar(turmaId, mes);
    if (r.ok) {
      setAviso(r.criadas === 0 ? "Aulas já geradas." : r.criadas === 1 ? "1 aula criada." : `${r.criadas} aulas criadas.`);
      router.refresh();
    } else {
      setErro(r.erro);
    }
    setOcupado(false);
  }

  return (
    <section className="cartao campos" aria-label="Gerar aulas">
      <h2 className="rotulo-secao">Aulas do mês</h2>
      <div className="campo">
        <label htmlFor={`mes-${turmaId}`}>Mês</label>
        <select id={`mes-${turmaId}`} value={mes} onChange={(e) => setMes(e.target.value)}>
          {meses.map((m) => (
            <option key={m.valor} value={m.valor}>
              {m.rotulo}
            </option>
          ))}
        </select>
      </div>
      <button type="button" className="botao-forte" disabled={ocupado} onClick={() => void aoGerar()}>
        Gerar aulas
      </button>
      {aviso ? <p role="status">{aviso}</p> : null}
      {erro ? (
        <p role="alert" className="erro-campo">
          {erro}
        </p>
      ) : null}
    </section>
  );
}
