import { createSerwistRoute } from "@serwist/turbopack";

// Pre-cache dos assets de build. As páginas não entram aqui: o SW instala antes
// do login e guardaria o redirecionamento para /entrar no lugar da tela. Elas vão
// para o cache de telas depois do login (mecanismo da v1, hoje desativado: o sw.ts não guarda mais páginas).
export const { dynamic, dynamicParams, revalidate, generateStaticParams, GET } =
  createSerwistRoute({
    swSrc: "src/app/sw.ts",
    useNativeEsbuild: true,
  });
