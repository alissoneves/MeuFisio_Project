"use client";

import { useState } from "react";
import { renderizarModelo, urlWhatsAppComTexto } from "@/lib/whatsapp";
import type { TipoMensagem } from "@/lib/whatsapp";

type Props = {
  pacienteId: string;
  escalaId: string;
  nomeEscala: string;
  telefone: string | null;
  primeiroNome: string;
  /** Texto do modelo "questionario" da organização. */
  modelo: string;
  criar: (pacienteId: string, escalaId: string) => Promise<{ ok: true; caminho: string } | { ok: false; erro: string }>;
  registrar: (pacienteId: string, atendimentoId: string | null, tipo: TipoMensagem) => Promise<void>;
};

/** Gera o link do questionário (7 dias) e oferece o envio no WhatsApp: dois toques, sem popup bloqueado. */
export function EnviarQuestionario({ pacienteId, escalaId, nomeEscala, telefone, primeiroNome, modelo, criar, registrar }: Props) {
  const [url, setUrl] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [gerando, setGerando] = useState(false);

  async function gerar() {
    setGerando(true);
    setErro(null);
    const r = await criar(pacienteId, escalaId);
    if (r.ok) {
      const link = `${window.location.origin}${r.caminho}`;
      setUrl(urlWhatsAppComTexto(telefone ?? "", renderizarModelo(modelo, { primeiro_nome: primeiroNome, nome: primeiroNome, link })));
    } else {
      setErro(r.erro);
    }
    setGerando(false);
  }

  return (
    <div className="lanc-linha">
      <span>
        <strong>{nomeEscala}</strong>
        {telefone ? null : (
          <>
            <br />
            <small className="vazio">Sem telefone cadastrado.</small>
          </>
        )}
      </span>
      {url ? (
        <a
          className="botao-whats"
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => void registrar(pacienteId, null, "questionario")}
        >
          Enviar no WhatsApp
        </a>
      ) : (
        <button
          type="button"
          className="botao-secundario"
          disabled={!telefone || gerando}
          aria-label={`Gerar link: ${nomeEscala}`}
          onClick={gerar}
        >
          Gerar link
        </button>
      )}
      {erro ? (
        <p role="alert" className="erro-campo">
          {erro}
        </p>
      ) : null}
    </div>
  );
}
