"use client";

import { useEffect, useState } from "react";
import type { PacoteConteudo } from "./schema";

let promessa: Promise<PacoteConteudo> | null = null;
let carregado: PacoteConteudo | null = null;

async function baixar(): Promise<PacoteConteudo> {
  const atual = await fetch("/conteudo/atual.json");
  if (!atual.ok) throw new Error(`atual.json: ${atual.status}`);
  const { versao } = (await atual.json()) as { versao: string };
  if (!/^[a-z0-9]+$/i.test(versao)) throw new Error("versão inválida");
  const r = await fetch(`/conteudo/${versao}.json`);
  if (!r.ok) throw new Error(`${versao}.json: ${r.status}`);
  return (await r.json()) as PacoteConteudo;
}

/** Baixa o pacote uma vez por sessão da página; se falhar, a próxima chamada tenta de novo. */
export function carregarPacote(): Promise<PacoteConteudo> {
  promessa ??= baixar().then(
    (p) => (carregado = p),
    (e) => {
      promessa = null;
      throw e;
    },
  );
  return promessa;
}

/**
 * Pacote de conteúdo atual: `/conteudo/atual.json` aponta a versão, depois
 * `/conteudo/<versao>.json`. Offline, o service worker responde do cache.
 */
export function usePacoteConteudo(): { pacote: PacoteConteudo | null; carregando: boolean } {
  const [pacote, setPacote] = useState<PacoteConteudo | null>(carregado);
  const [carregando, setCarregando] = useState(carregado === null);

  useEffect(() => {
    if (carregado) return;
    let ativo = true;
    carregarPacote()
      .then((p) => ativo && setPacote(p))
      .catch(() => {
        /* sem rede e sem cache: a tela mostra o estado vazio */
      })
      .finally(() => ativo && setCarregando(false));
    return () => {
      ativo = false;
    };
  }, []);

  return { pacote, carregando };
}
