"use client";

import { useEffect } from "react";
import { carregarPacote } from "@/conteudo/carregar";
import { TELAS_OFFLINE } from "@/lib/caches";

/** Telas de criar/abrir caso + o pacote de conteúdo que elas usam. */
async function urlsParaGuardar(): Promise<string[]> {
  const urls = [...TELAS_OFFLINE, "/conteudo/atual.json"];
  try {
    urls.push(`/conteudo/${(await carregarPacote()).versao}.json`);
  } catch {
    /* sem pacote agora: as telas ainda são guardadas */
  }
  return urls;
}

/** Espera o SW terminar de ativar: na ativação ele descarta as telas da versão anterior (sw.ts). */
function ativado(sw: ServiceWorker): Promise<void> {
  if (sw.state === "activated") return Promise.resolve();
  return new Promise((ok) => {
    const ver = () => {
      if (sw.state !== "activated") return;
      sw.removeEventListener("statechange", ver);
      ok();
    };
    sw.addEventListener("statechange", ver);
  });
}

async function pedirAoSW(sw: ServiceWorker | null | undefined) {
  if (!sw) return;
  await ativado(sw);
  if (!navigator.onLine) return;
  sw.postMessage({ type: "CACHE_URLS", payload: { urlsToCache: await urlsParaGuardar() } });
}

/**
 * Nas telas logadas: pede ao service worker para guardar (ou atualizar) as
 * telas que abrem offline e o pacote de conteúdo, para que um caso novo possa
 * ser criado e aberto sem internet (I7) — inclusive logo após o primeiro login,
 * quando o SW ainda não controlava a página que baixou o conteúdo. Repete quando
 * um SW novo assume (deploy novo → HTML com os assets novos).
 */
export function AquecerTelas() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    const sw = navigator.serviceWorker;
    let vivo = true;
    sw.ready
      .then((reg) => {
        if (vivo) void pedirAoSW(reg.active);
      })
      .catch(() => {});
    const aoTrocar = () => void pedirAoSW(sw.controller);
    sw.addEventListener("controllerchange", aoTrocar);
    return () => {
      vivo = false;
      sw.removeEventListener("controllerchange", aoTrocar);
    };
  }, []);
  return null;
}
