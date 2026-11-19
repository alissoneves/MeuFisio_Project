/// <reference lib="esnext" />
/// <reference lib="webworker" />
import { defaultCache } from "@serwist/turbopack/worker";
import type { PrecacheEntry, SerwistGlobalConfig } from "serwist";
import { CacheFirst, ExpirationPlugin, NetworkFirst, Serwist } from "serwist";

declare global {
  interface WorkerGlobalScope extends SerwistGlobalConfig {
    __SW_MANIFEST: (PrecacheEntry | string)[] | undefined;
  }
}

declare const self: ServiceWorkerGlobalScope;

const serwist = new Serwist({
  // App shell: assets de build + paginas listadas no manifesto injetado.
  precacheEntries: self.__SW_MANIFEST,
  skipWaiting: true,
  clientsClaim: true,
  navigationPreload: true,
  runtimeCaching: [
    {
      // Ponteiro da versão atual: rede primeiro (para receber versões novas), cache offline.
      matcher: ({ url, sameOrigin }) => sameOrigin && url.pathname === "/conteudo/atual.json",
      handler: new NetworkFirst({ cacheName: "meufisio-conteudo-atual", networkTimeoutSeconds: 4 }),
    },
    {
      // Pacotes versionados (imutáveis): cache primeiro, funciona offline.
      matcher: ({ url, sameOrigin }) =>
        sameOrigin && /^\/conteudo\/.+\.json$/.test(url.pathname),
      handler: new CacheFirst({
        cacheName: "meufisio-conteudo",
        plugins: [new ExpirationPlugin({ maxEntries: 200 })],
      }),
    },
    ...defaultCache,
  ],
});

serwist.addEventListeners();
