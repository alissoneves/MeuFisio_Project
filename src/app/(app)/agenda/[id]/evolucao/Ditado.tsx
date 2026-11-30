"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { criarTranscritor, type MotivoErro, type Transcritor } from "@/lib/ia/transcricao";

const MENSAGENS: Record<MotivoErro, string> = {
  permissao: "Permita o uso do microfone no navegador para ditar.",
  "sem-fala": "Não ouvi nada. Tente de novo.",
  indisponivel: "O ditado não está disponível agora. Digite o texto.",
};

type Props = {
  /** Recebe o texto acumulado da sessão de ditado. */
  aoTexto: (texto: string) => void;
  aoIniciar?: () => void;
  /** Injetável para teste; por padrão usa a voz do navegador. */
  criar?: () => Transcritor;
};

export function Ditado({ aoTexto, aoIniciar, criar = () => criarTranscritor(window) }: Props) {
  const ouvindo = useRef(false);
  // No servidor não há `window`: o botão só aparece depois de montado no navegador.
  const montado = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
  // `criar` é estável por montagem; recriar o transcritor no meio de um ditado o interromperia.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const transcritor = useMemo(() => (montado ? criar() : null), [montado]);
  const [ativo, setAtivo] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(
    () => () => {
      if (ouvindo.current) transcritor?.parar();
    },
    [transcritor],
  );

  if (!transcritor?.suportado) return null;

  function alternar() {
    const t = transcritor;
    if (!t) return;
    if (ativo) {
      t.parar();
      ouvindo.current = false;
      setAtivo(false);
      return;
    }
    setErro(null);
    aoIniciar?.();
    ouvindo.current = true;
    setAtivo(true);
    t.iniciar(
      (texto) => aoTexto(texto),
      (motivo) => {
        ouvindo.current = false;
        setAtivo(false);
        setErro(MENSAGENS[motivo]);
      },
      () => {
        ouvindo.current = false;
        setAtivo(false);
      },
    );
  }

  return (
    <div className="campos">
      <button type="button" className={ativo ? "botao-forte" : "botao-secundario"} onClick={alternar} aria-pressed={ativo}>
        {ativo ? "Parar" : "Ditar"}
      </button>
      <p className="vazio">
        O ditado usa o serviço de voz do seu navegador. No Chrome e no Android, o áudio é processado pelo Google.
      </p>
      {erro ? (
        <p role="alert" className="erro-campo">
          {erro}
        </p>
      ) : null}
    </div>
  );
}
