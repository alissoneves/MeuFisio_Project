"use client";

import { useState } from "react";
import { AVISO_IA } from "@/lib/ia/evolucao";

type Tipo = "resumo" | "plano";

/** Resumo do histórico e sugestão de objetivos e plano. Só mostra o texto: nada é salvo sem o profissional. */
export function AcoesIA({ pacienteId }: { pacienteId: string }) {
  const [carregando, setCarregando] = useState<Tipo | null>(null);
  const [texto, setTexto] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [copiado, setCopiado] = useState(false);

  async function pedir(tipo: Tipo) {
    setCarregando(tipo);
    setErro(null);
    setTexto(null);
    setCopiado(false);
    try {
      const r = await fetch("/api/ia/historico", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ pacienteId, tipo }),
      });
      const corpo = (await r.json().catch(() => null)) as { texto?: string; erro?: string } | null;
      if (!r.ok || !corpo?.texto) setErro(corpo?.erro ?? "Não foi possível consultar a IA agora.");
      else setTexto(corpo.texto);
    } catch {
      setErro("Não foi possível consultar a IA agora.");
    } finally {
      setCarregando(null);
    }
  }

  async function copiar() {
    if (!texto) return;
    try {
      await navigator.clipboard.writeText(texto);
      setCopiado(true);
    } catch {
      setErro("Não foi possível copiar. Selecione o texto e copie.");
    }
  }

  return (
    <section className="cartao campos" aria-label="IA sobre o histórico">
      <h2 className="rotulo-secao">Ajuda da IA (opcional)</h2>
      <div className="acoes-linha">
        <button type="button" className="botao-secundario" disabled={carregando !== null} onClick={() => void pedir("resumo")}>
          Resumir histórico
        </button>
        <button type="button" className="botao-secundario" disabled={carregando !== null} onClick={() => void pedir("plano")}>
          Sugerir objetivos e plano
        </button>
      </div>
      {carregando ? (
        <p role="status" className="vazio">
          Consultando a IA…
        </p>
      ) : null}
      {erro ? (
        <p role="alert" className="erro-campo">
          {erro}
        </p>
      ) : null}
      {texto ? (
        <div className="campos">
          <p style={{ whiteSpace: "pre-wrap" }}>{texto}</p>
          <p className="vazio">{AVISO_IA}</p>
          <button type="button" className="botao-secundario" onClick={() => void copiar()}>
            Copiar texto
          </button>
          {copiado ? <p role="status">Copiado.</p> : null}
        </div>
      ) : null}
    </section>
  );
}
