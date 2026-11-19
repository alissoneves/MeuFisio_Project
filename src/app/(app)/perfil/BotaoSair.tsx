"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { limparCachesPrivados } from "@/lib/caches";
import { esquecerUsuario, limparLocal, listarPendentes, sincronizarAgora } from "@/lib/casos/fila-offline";
import { limparCacheLiberacoes } from "@/lib/liberacoes";
import { criarClienteNavegador } from "@/lib/supabase/navegador";

/**
 * Sai da conta. Antes tenta enviar os casos pendentes; depois apaga os casos
 * guardados no aparelho e os caches de páginas, para quem entrar em seguida
 * não ver nem receber os casos desta conta.
 */
export function BotaoSair() {
  const router = useRouter();
  const [saindo, setSaindo] = useState(false);

  async function sair() {
    setSaindo(true);
    try {
      await sincronizarAgora();
      const pendentes = await listarPendentes().catch(() => []);
      if (
        pendentes.length > 0 &&
        !window.confirm(
          `${pendentes.length} caso(s) ainda não foram enviados (sem conexão?). Se sair agora, eles serão perdidos. Sair mesmo assim?`,
        )
      ) {
        return;
      }
      await criarClienteNavegador().auth.signOut();
      await limparLocal().catch(() => undefined);
      await limparCachesPrivados().catch(() => undefined);
      esquecerUsuario();
      limparCacheLiberacoes();
      router.replace("/entrar");
      router.refresh();
    } finally {
      setSaindo(false);
    }
  }

  return (
    <button type="button" className="botao-secundario" onClick={sair} disabled={saindo}>
      {saindo ? "Saindo…" : "Sair"}
    </button>
  );
}
