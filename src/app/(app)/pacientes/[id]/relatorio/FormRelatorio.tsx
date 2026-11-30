"use client";

import { useState, type FormEvent } from "react";
import { ROTULOS_SECAO, SECOES } from "@/lib/relatorio";

const SECOES_MARCAVEIS = SECOES.filter((s) => s !== "resumo" && s !== "proximos");

function nomeDoArquivo(resposta: Response): string {
  const m = /filename="([^"]+)"/.exec(resposta.headers.get("content-disposition") ?? "");
  return m?.[1] ?? "relatorio.pdf";
}

/** Pede o PDF por fetch: o erro aparece aqui, com o que foi digitado, em vez de uma página JSON crua. */
export function FormRelatorio({ pacienteId, de, ate }: { pacienteId: string; de: string; ate: string }) {
  const [erro, setErro] = useState<string | null>(null);
  const [gerando, setGerando] = useState(false);

  async function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const dados = new FormData(e.currentTarget);
    // Resumo e próximos passos só entram se houver texto.
    for (const s of ["resumo", "proximos"] as const) {
      if (String(dados.get(s) ?? "").trim()) dados.append("secoes", s);
    }
    setGerando(true);
    setErro(null);
    try {
      const r = await fetch(`/pacientes/${pacienteId}/relatorio/pdf`, { method: "POST", body: dados });
      if (!r.ok) {
        const corpo = (await r.json().catch(() => null)) as { erro?: string } | null;
        setErro(corpo?.erro ?? "Não foi possível gerar o PDF.");
        return;
      }
      const url = URL.createObjectURL(await r.blob());
      const a = document.createElement("a");
      a.href = url;
      a.download = nomeDoArquivo(r);
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch {
      setErro("Não foi possível gerar o PDF.");
    } finally {
      setGerando(false);
    }
  }

  return (
    <form className="campos" onSubmit={enviar}>
      <section className="cartao campos">
        <div className="campo">
          <label htmlFor="rel-de">De</label>
          <input id="rel-de" name="de" type="date" defaultValue={de} required />
        </div>
        <div className="campo">
          <label htmlFor="rel-ate">Até</label>
          <input id="rel-ate" name="ate" type="date" defaultValue={ate} required />
        </div>
        <fieldset className="campo">
          <legend>O que entra no relatório</legend>
          {SECOES_MARCAVEIS.map((s) => (
            <label key={s} style={{ display: "flex", gap: 8, alignItems: "center" }}>
              <input type="checkbox" name="secoes" value={s} defaultChecked />
              {ROTULOS_SECAO[s]}
            </label>
          ))}
        </fieldset>
      </section>
      <section className="cartao campos">
        <div className="campo">
          <label htmlFor="rel-resumo">Resumo da evolução (opcional)</label>
          <textarea id="rel-resumo" name="resumo" rows={5} maxLength={2000} placeholder="Escreva em linguagem simples para o paciente." />
        </div>
        <div className="campo">
          <label htmlFor="rel-proximos">Próximos passos (opcional)</label>
          <textarea id="rel-proximos" name="proximos" rows={3} maxLength={1000} />
        </div>
      </section>
      {erro ? (
        <p role="alert" className="erro-campo">
          {erro}
        </p>
      ) : null}
      <button type="submit" className="botao-forte" disabled={gerando}>
        Gerar PDF
      </button>
    </form>
  );
}
