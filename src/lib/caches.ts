/**
 * Caches do service worker com dados do usuário. O SW nunca guarda `/api/`
 * (sempre rede: a cópia do aparelho fica no IndexedDB, com dono e `revisao`),
 * e ao sair/trocar de conta os caches de páginas são apagados para quem entrar
 * depois não ver, offline, os casos da conta anterior.
 */

/** Exportação, PDF do relatório e anexos de um paciente: dados de saúde baixados; nunca ficam em cache do aparelho. */
export function ehDownloadPrivado(url: URL, sameOrigin: boolean): boolean {
  return sameOrigin && /^\/(pacientes\/[^/]+\/(exportar|relatorio\/pdf|anexos\/[^/]+)|financeiro\/exportar)$/.test(url.pathname);
}

/** Caches do Serwist que guardariam páginas, payload RSC e respostas genéricas: com dados de saúde, nenhum deles pode existir. */
const CACHES_PRIVADOS = ["pages", "pages-rsc", "pages-rsc-prefetch", "others", "next-data"];

/** O `defaultCache` do Serwist sem as regras que guardam telas e respostas com dados de pacientes (ficam só os arquivos estáticos). */
export function semCachesPrivados<T extends { handler: unknown }>(entradas: readonly T[]): T[] {
  return entradas.filter((e) => {
    const nome = (e.handler as { cacheName?: string } | null)?.cacheName;
    return !nome || !CACHES_PRIVADOS.includes(nome);
  });
}

/** `/api/*` da própria origem: só rede (sem cache em runtime). */
export function ehApiPrivada(url: URL, sameOrigin: boolean): boolean {
  return sameOrigin && url.pathname.startsWith("/api/");
}

/**
 * Telas que abrem offline (I7): início e criar/abrir caso. São páginas fixas
 * (dados na query, lidos no navegador — ver `rotas.ts`). O app pede ao SW para
 * guardá-las depois do login (`AquecerTelas`); offline, a navegação recebe a
 * cópia guardada, qualquer que seja a query.
 */
export const TELAS_OFFLINE: readonly string[] = [
  "/",
  "/investigar/novo",
  "/investigar/caso",
  "/avaliar",
  "/avaliar/nova",
  "/avaliar/caso",
];

/** Cache das telas: têm o nome do usuário, então é apagado ao sair. */
export const CACHE_TELAS = "meufisio-telas";

type PedidoSW = {
  url: URL;
  sameOrigin: boolean;
  request: { method: string; headers: Headers };
};

/** HTML de uma tela offline (navegação ou aquecimento); payload RSC fica de fora. */
export function ehTelaOffline({ url, sameOrigin, request }: PedidoSW): boolean {
  return (
    sameOrigin &&
    request.method === "GET" &&
    TELAS_OFFLINE.includes(url.pathname) &&
    request.headers.get("RSC") !== "1" &&
    !url.searchParams.has("_rsc")
  );
}

/** Uma entrada por tela: a chave do cache ignora a query. */
export function chaveDaTela(url: string): string {
  const u = new URL(url);
  return `${u.origin}${u.pathname}`;
}

/** Só a página de verdade: sem redirecionamento (sessão vencida → /entrar) nem erro. */
export function respostaDeTelaGuardavel(r: { status: number; redirected: boolean; type: string }): boolean {
  return r.status === 200 && !r.redirected && r.type === "basic";
}

/** Caches que ficam ao sair: shell do app (precache) e pacotes de conteúdo. */
const PUBLICOS = /^(serwist-precache|meufisio-conteudo)/;

/** Apaga os caches de páginas/API (dados da conta). Sem Cache Storage, não faz nada. */
export async function limparCachesPrivados(): Promise<void> {
  if (typeof caches === "undefined") return;
  const nomes = await caches.keys();
  await Promise.all(nomes.filter((n) => !PUBLICOS.test(n)).map((n) => caches.delete(n)));
}

/**
 * Deploy novo: o SW novo descarta as telas guardadas pela versão anterior (o
 * HTML aponta para chunks que o precache novo já removeu). `AquecerTelas`
 * guarda as telas novas quando o SW novo assume (controllerchange).
 */
export async function descartarTelasDeOutraVersao(api: Pick<CacheStorage, "delete">): Promise<void> {
  await api.delete(CACHE_TELAS);
}
