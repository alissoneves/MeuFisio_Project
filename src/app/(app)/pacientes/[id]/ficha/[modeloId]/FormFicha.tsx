"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import type { CampoModelo } from "@/lib/fichas";
import { MSG_SEM_REDE } from "@/lib/mensagens";
import type { ResultadoAcao } from "@/lib/pacientes";

type Props = {
  pacienteId: string;
  modelo: { id: string; nome: string; campos: CampoModelo[] };
  preencher: (pacienteId: string, modeloId: string, valores: Record<string, unknown>) => Promise<ResultadoAcao>;
};

/** Um campo por tipo; o servidor valida e guarda a cópia dos campos junto com a ficha. */
export function FormFicha({ pacienteId, modelo, preencher }: Props) {
  const roteador = useRouter();
  const [valores, setValores] = useState<Record<string, string>>({});
  const [erros, setErros] = useState<Record<string, string>>({});
  const [enviando, setEnviando] = useState(false);
  const mudar = (id: string, v: string) => setValores((x) => ({ ...x, [id]: v }));

  async function enviar(e: FormEvent) {
    e.preventDefault();
    setEnviando(true);
    setErros({});
    try {
      const r = await preencher(pacienteId, modelo.id, valores);
      if (r.ok) roteador.push(`/pacientes/${pacienteId}?aba=avaliacoes`);
      else setErros(r.erros);
    } catch {
      setErros({ _form: MSG_SEM_REDE });
    } finally {
      setEnviando(false);
    }
  }

  return (
    <form className="campos" onSubmit={(e) => void enviar(e)}>
      {modelo.campos.map((c) => {
        const id = `ficha-${c.id}`;
        const rotulo = c.unidade ? `${c.rotulo} (${c.unidade})` : c.rotulo;
        const invalido = erros[c.id] ? true : undefined;
        return (
          <div key={c.id} className="campo">
            <label htmlFor={id}>{rotulo}</label>
            {c.tipo === "nota" ? (
              <select id={id} value={valores[c.id] ?? ""} aria-invalid={invalido} onChange={(e) => mudar(c.id, e.target.value)}>
                <option value="">—</option>
                {Array.from({ length: 11 }, (_, n) => (
                  <option key={n} value={String(n)}>
                    {n}
                  </option>
                ))}
              </select>
            ) : c.tipo === "sim_nao" ? (
              <select id={id} value={valores[c.id] ?? ""} aria-invalid={invalido} onChange={(e) => mudar(c.id, e.target.value)}>
                <option value="">—</option>
                <option value="sim">Sim</option>
                <option value="nao">Não</option>
              </select>
            ) : (
              <input
                id={id}
                value={valores[c.id] ?? ""}
                inputMode={c.tipo === "numero" ? "decimal" : undefined}
                maxLength={c.tipo === "texto" ? 200 : 12}
                aria-invalid={invalido}
                onChange={(e) => mudar(c.id, e.target.value)}
              />
            )}
            {erros[c.id] ? (
              <p role="alert" className="erro-campo">
                {erros[c.id]}
              </p>
            ) : null}
          </div>
        );
      })}
      {erros._form ? (
        <p role="alert" className="erro-campo">
          {erros._form}
        </p>
      ) : null}
      <button type="submit" className="botao-forte" disabled={enviando}>
        Salvar ficha
      </button>
    </form>
  );
}
