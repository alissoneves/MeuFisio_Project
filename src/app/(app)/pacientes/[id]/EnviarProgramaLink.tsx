"use client";

import { useState } from "react";
import { renderizarModelo, urlWhatsAppComTexto, type TipoMensagem } from "@/lib/whatsapp";

type Props = {
  pacienteId: string;
  programaId: string;
  nomePrograma: string;
  telefone: string | null;
  primeiroNome: string;
  /** Texto do modelo "exercicios" da organização. */
  modelo: string;
  criar: (programaId: string) => Promise<{ ok: true; caminho: string } | { ok: false; erro: string }>;
  registrar: (pacienteId: string, atendimentoId: string | null, tipo: TipoMensagem) => Promise<void>;
};

/** Gera o link do programa e oferece o envio no WhatsApp: dois toques, sem popup bloqueado. */
export function EnviarProgramaLink({ pacienteId, programaId, nomePrograma, telefone, primeiroNome, modelo, criar, registrar }: Props) {
  const [url, setUrl] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [gerando, setGerando] = useState(false);

  async function gerar() {
    setGerando(true);
    setErro(null);
    const r = await criar(programaId);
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
      {url ? (
        <a
          className="botao-whats"
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => void registrar(pacienteId, null, "exercicios")}
        >
          Enviar no WhatsApp
        </a>
      ) : (
        <button type="button" className="botao-secundario" disabled={!telefone || gerando} aria-label={`Gerar link: ${nomePrograma}`} onClick={gerar}>
          Gerar link para o paciente
        </button>
      )}
      {telefone ? null : <small className="vazio">Sem telefone cadastrado.</small>}
      {erro ? (
        <p role="alert" className="erro-campo">
          {erro}
        </p>
      ) : null}
    </div>
  );
}
