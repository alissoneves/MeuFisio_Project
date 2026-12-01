/// <reference lib="esnext" />
/// <reference lib="webworker" />
import { defaultCache } from "@serwist/turbopack/worker";
import type { PrecacheEntry, SerwistGlobalConfig } from "serwist";
import { CacheFirst, ExpirationPlugin, NetworkFirst, NetworkOnly, Serwist } from "serwist";
import {
  descartarTelasDeOutraVersao,
  ehApiPrivada,
  ehDownloadPrivado,
  semCachesPrivados,
} from "@/lib/caches";

declare global {
  interface WorkerGlobalScope extends SerwistGlobalConfig {
    __SW_MANIFEST: (PrecacheEntry | string)[] | undefined;
  }
}

declare const self: ServiceWorkerGlobalScope;

// Registrado antes do Serwist: o descarte começa antes do clientsClaim, que
// dispara o controllerchange e o novo aquecimento das telas.
self.addEventListener("activate", (e) => e.waitUntil(descartarTelasDeOutraVersao(caches)));

const serwist = new Serwist({
  // Assets de build. As páginas (HTML com a sessão) ficam no cache de telas, abaixo.
  precacheEntries: self.__SW_MANIFEST,
  skipWaiting: true,
  clientsClaim: true,
  navigationPreload: true,
  runtimeCaching: [
    {
      // Dados do usuário: sempre rede. Uma resposta velha em cache, offline,
      // faria a tela mostrar e regravar uma versão antiga do caso.
      matcher: ({ url, sameOrigin }) => ehApiPrivada(url, sameOrigin),
      handler: new NetworkOnly(),
    },
    {
      // Exportação e PDF do paciente: dados de saúde baixados, nunca guardados em cache.
      matcher: ({ url, sameOrigin }) => ehDownloadPrivado(url, sameOrigin),
      handler: new NetworkOnly(),
    },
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
    // Só arquivos estáticos (JS, CSS, imagens, fontes): telas e respostas com dados de pacientes nunca ficam no aparelho.
    ...semCachesPrivados(defaultCache),
  ],
});

serwist.addEventListeners();
