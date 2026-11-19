/**
 * Caches do service worker com dados do usuário. O SW nunca guarda `/api/`
 * (sempre rede: a cópia do aparelho fica no IndexedDB, com dono e `revisao`),
 * e ao sair/trocar de conta os caches de páginas são apagados para quem entrar
 * depois não ver, offline, os casos da conta anterior.
 */

/** `/api/*` da própria origem: só rede (sem cache em runtime). */
export function ehApiPrivada(url: URL, sameOrigin: boolean): boolean {
  return sameOrigin && url.pathname.startsWith("/api/");
}

/** Caches que ficam ao sair: shell do app (precache) e pacotes de conteúdo. */
const PUBLICOS = /^(serwist-precache|meufisio-conteudo)/;

/** Apaga os caches de páginas/API (dados da conta). Sem Cache Storage, não faz nada. */
export async function limparCachesPrivados(): Promise<void> {
  if (typeof caches === "undefined") return;
  const nomes = await caches.keys();
  await Promise.all(nomes.filter((n) => !PUBLICOS.test(n)).map((n) => caches.delete(n)));
}
