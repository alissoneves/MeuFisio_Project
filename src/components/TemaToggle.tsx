"use client";

import { useState } from "react";

export const CHAVE_TEMA = "meufisio-tema";
type Tema = "claro" | "escuro";

function temaAtual(): Tema {
  const explicito = document.documentElement.dataset.tema;
  if (explicito === "claro" || explicito === "escuro") return explicito;
  return window.matchMedia?.("(prefers-color-scheme: dark)").matches ? "escuro" : "claro";
}

export function TemaToggle() {
  const [tema, setTema] = useState<Tema | null>(null);

  function alternar() {
    const proximo: Tema = temaAtual() === "claro" ? "escuro" : "claro";
    document.documentElement.dataset.tema = proximo;
    try {
      localStorage.setItem(CHAVE_TEMA, proximo);
    } catch {
      /* armazenamento indisponivel */
    }
    setTema(proximo);
  }

  return (
    <button
      type="button"
      onClick={alternar}
      className="tema-toggle"
      aria-label={tema === "escuro" ? "Usar tema claro" : "Alternar tema claro e escuro"}
      title="Alternar tema"
    >
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
        <circle cx="12" cy="12" r="8.5" />
        <path d="M12 3.5v17" />
        <path d="M12 3.5a8.5 8.5 0 0 1 0 17z" fill="currentColor" />
      </svg>
    </button>
  );
}
