"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";

/** Envia foto ou PDF ao paciente por fetch: o erro aparece aqui e a ficha atualiza no sucesso. */
export function FormAnexo({ pacienteId }: { pacienteId: string }) {
  const roteador = useRouter();
  const campo = useRef<HTMLInputElement>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const arquivo = campo.current?.files?.[0];
    if (!arquivo) {
      setErro("Escolha um arquivo.");
      return;
    }
    setEnviando(true);
    setErro(null);
    try {
      const dados = new FormData();
      dados.set("arquivo", arquivo);
      const r = await fetch(`/pacientes/${pacienteId}/anexos`, { method: "POST", body: dados });
      if (!r.ok) {
        const corpo = (await r.json().catch(() => null)) as { erro?: string } | null;
        setErro(corpo?.erro ?? "Não foi possível anexar. Tente de novo.");
        return;
      }
      if (campo.current) campo.current.value = "";
      roteador.refresh();
    } catch {
      setErro("Não foi possível anexar. Tente de novo.");
    } finally {
      setEnviando(false);
    }
  }

  return (
    <form className="campos" onSubmit={enviar}>
      <div className="campo">
        <label htmlFor="anexo-arquivo">Arquivo (foto ou PDF, até 10 MB)</label>
        <input id="anexo-arquivo" ref={campo} type="file" accept="image/jpeg,image/png,image/webp,application/pdf" />
      </div>
      {erro ? (
        <p role="alert" className="erro-campo">
          {erro}
        </p>
      ) : null}
      <button type="submit" className="botao-secundario" disabled={enviando}>
        Anexar
      </button>
    </form>
  );
}
