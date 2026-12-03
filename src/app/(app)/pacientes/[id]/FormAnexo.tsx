"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import { MAX_BYTES } from "@/lib/anexos";

/** Envia foto ou PDF ao paciente por fetch: o erro aparece aqui e a ficha atualiza no sucesso. */
export function FormAnexo({ pacienteId }: { pacienteId: string }) {
  const roteador = useRouter();
  const campo = useRef<HTMLInputElement>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);

  async function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const arquivo = campo.current?.files?.[0];
    if (!arquivo) {
      setErro("Escolha um arquivo.");
      return;
    }
    if (arquivo.size > MAX_BYTES) {
      setErro("O arquivo passa de 4 MB. Reduza a foto ou envie um PDF menor.");
      return;
    }
    setEnviando(true);
    setErro(null);
    setAviso(null);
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
      setAviso("Anexo enviado.");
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
        <label htmlFor="anexo-arquivo">Arquivo (foto ou PDF, até 4 MB)</label>
        <input
          id="anexo-arquivo"
          ref={campo}
          type="file"
          aria-invalid={erro ? true : undefined}
          aria-describedby={erro ? "anexo-erro" : undefined}
          accept="image/jpeg,image/png,image/webp,application/pdf"
        />
      </div>
      {erro ? (
        <p id="anexo-erro" role="alert" className="erro-campo">
          {erro}
        </p>
      ) : null}
      <button type="submit" className="botao-secundario" disabled={enviando}>
        {enviando ? "Enviando…" : "Anexar"}
      </button>
      {aviso ? <p role="status">{aviso}</p> : null}
    </form>
  );
}
