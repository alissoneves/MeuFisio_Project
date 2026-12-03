"use client";

import Link from "next/link";
import { useId, useState } from "react";
import {
  renderizarModelo,
  rotuloMensagem,
  urlWhatsAppComTexto,
  type TipoMensagem,
  type Variaveis,
} from "@/lib/whatsapp";

type Props = {
  paciente: { id: string; telefone: string | null };
  atendimentoId: string;
  /** Padrão da aplicação sobrescrito pelos modelos da organização. */
  modelos: Record<TipoMensagem, string>;
  /** Variáveis do atendimento (sem o link, que é gerado aqui). */
  vars: Variaveis;
  registrar: (pacienteId: string, atendimentoId: string | null, tipo: TipoMensagem) => Promise<void>;
  gerarLink: (atendimentoId: string) => Promise<{ ok: true; caminho: string } | { ok: false; erro: string }>;
  tipos?: TipoMensagem[];
};

const TIPOS_DO_ATENDIMENTO: TipoMensagem[] = ["confirmacao", "lembrete", "remarcacao", "a_caminho"];

export function BotoesWhatsApp({
  paciente,
  atendimentoId,
  modelos,
  vars,
  registrar,
  gerarLink,
  tipos = TIPOS_DO_ATENDIMENTO,
}: Props) {
  const idAviso = useId();
  const [link, setLink] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [gerando, setGerando] = useState(false);

  async function gerar() {
    setGerando(true);
    setErro(null);
    const r = await gerarLink(atendimentoId);
    if (r.ok) setLink(`${window.location.origin}${r.caminho}`);
    else setErro(r.erro);
    setGerando(false);
  }

  if (!paciente.telefone) {
    return (
      <section className="cartao" aria-label="Mensagens no WhatsApp">
        <h2 className="rotulo-secao">WhatsApp</h2>
        <div className="botoes-whats">
          {tipos.map((t) => (
            <button key={t} type="button" className="botao-secundario" disabled>
              {rotuloMensagem(t)}
            </button>
          ))}
        </div>
        <p className="vazio">Cadastre o telefone do paciente para enviar mensagens.</p>
        <Link className="botao-secundario" href={`/pacientes/${paciente.id}/editar`}>
          Cadastrar telefone
        </Link>
      </section>
    );
  }

  return (
    <section className="cartao" aria-label="Mensagens no WhatsApp">
      <h2 className="rotulo-secao">WhatsApp</h2>
      <div className="botoes-whats">
        {tipos.map((tipo) => {
          // Um modelo com {link} não sai sem o link: o paciente receberia "Confirme por aqui:" sem nada para tocar.
          if (!link && modelos[tipo].includes("{link}")) {
            return (
              <button key={tipo} type="button" className="botao-secundario" disabled aria-describedby={`${idAviso}-link`}>
                {rotuloMensagem(tipo)}
              </button>
            );
          }
          const texto = renderizarModelo(modelos[tipo], { ...vars, link: link ?? "" });
          return (
            <a
              key={tipo}
              className="botao-whats"
              href={urlWhatsAppComTexto(paciente.telefone as string, texto)}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => void registrar(paciente.id, atendimentoId, tipo)}
            >
              {rotuloMensagem(tipo)}
            </a>
          );
        })}
      </div>
      {link ? (
        <p className="vazio">Link de confirmação pronto: já vai dentro das mensagens de confirmação e lembrete.</p>
      ) : (
        <>
          <p className="vazio" id={`${idAviso}-link`}>
            As mensagens que levam o link de confirmação só ficam disponíveis depois de gerar o link.
          </p>
          <button type="button" className="botao-secundario" disabled={gerando} onClick={() => void gerar()}>
            Gerar link de confirmação
          </button>
        </>
      )}
      {erro ? (
        <p role="alert" className="erro-campo">
          {erro}
        </p>
      ) : null}
    </section>
  );
}
