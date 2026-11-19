"use client";

import { useId, useState } from "react";
import { desmarcarRevisado, enviarSugestao, marcarRevisado } from "@/app/(app)/admin/revisao/acoes";
import { useLiberacoes } from "@/lib/liberacoes";

/**
 * Só para revisor/admin, junto de cada item de conteúdo: marcar/desfazer revisão
 * (com o hash atual) e sugerir correção.
 */
export function BotaoRevisao({ item, hash }: { item: string; hash: string | undefined }) {
  const lib = useLiberacoes();
  const id = useId();
  const [ocupado, setOcupado] = useState(false);
  const [sugerindo, setSugerindo] = useState(false);
  const [texto, setTexto] = useState("");
  const [msg, setMsg] = useState<string | null>(null);

  if (lib.papel !== "revisor" && lib.papel !== "admin") return null;
  const revisado = Boolean(hash && lib.revisado(item, hash));

  async function executar(fn: () => Promise<unknown>, depois: () => void, ok?: string) {
    setOcupado(true);
    setMsg(null);
    try {
      await fn();
      depois();
      if (ok) setMsg(ok);
    } catch (e) {
      setMsg(e instanceof Error && e.message ? e.message : "Não foi possível salvar.");
    } finally {
      setOcupado(false);
    }
  }

  return (
    <span className="botao-revisao">
      {revisado ? (
        <button
          type="button"
          className="mini ok"
          disabled={ocupado}
          onClick={() => executar(() => desmarcarRevisado(item), () => lib.atualizarRevisao(item, null))}
        >
          Desfazer revisão
        </button>
      ) : (
        <>
          <span className="selo-revisao">conteúdo em revisão</span>
          <button
            type="button"
            className="mini"
            disabled={ocupado || !hash}
            onClick={() => hash && executar(() => marcarRevisado(item, hash), () => lib.atualizarRevisao(item, hash))}
          >
            Marcar como revisado
          </button>
        </>
      )}
      <button type="button" className="mini" onClick={() => setSugerindo(!sugerindo)} aria-expanded={sugerindo}>
        Sugerir correção
      </button>
      {sugerindo ? (
        <span className="sugestao-form">
          <label htmlFor={id} className="sr-only">
            Sugestão para {item}
          </label>
          <textarea id={id} rows={3} maxLength={2000} value={texto} onChange={(e) => setTexto(e.target.value)} />
          <button
            type="button"
            className="mini"
            disabled={ocupado || texto.trim().length < 3}
            onClick={() =>
              executar(
                () => enviarSugestao(item, texto),
                () => {
                  setTexto("");
                  setSugerindo(false);
                },
                "Sugestão enviada.",
              )
            }
          >
            Enviar sugestão
          </button>
        </span>
      ) : null}
      {msg ? (
        <span className="mini-msg" role="status">
          {msg}
        </span>
      ) : null}
    </span>
  );
}
