"use client";

import { useEffect, useState } from "react";
import { registrarSincronizacaoAutomatica } from "@/lib/casos/fila-offline";

/**
 * Envia os casos pendentes ao abrir o app e sempre que a conexão volta.
 * Se algum caso foi substituído pela versão de outro aparelho (revisao maior),
 * avisa — exceto o caso aberto na tela, que recarrega e avisa sozinho.
 * (Lê o id da query em `location` no momento do conflito: `usePathname` no layout impediria o prerender.)
 */
export function SincronizarCasos() {
  const [alterados, setAlterados] = useState(0);

  useEffect(
    () =>
      registrarSincronizacaoAutomatica(undefined, (conflitos) => {
        const fora = conflitos.filter((c) => new URLSearchParams(window.location.search).get("id") !== c.id).length;
        if (fora > 0) setAlterados((n) => n + fora);
      }),
    [],
  );

  if (alterados === 0) return null;
  return (
    <div className="cartao aviso aviso-conflito" role="status">
      <p>
        {alterados === 1
          ? "1 caso foi alterado em outro aparelho. Mantivemos a versão mais recente."
          : `${alterados} casos foram alterados em outro aparelho. Mantivemos a versão mais recente.`}
      </p>
      <button type="button" className="botao-secundario" onClick={() => setAlterados(0)}>
        Ok
      </button>
    </div>
  );
}
