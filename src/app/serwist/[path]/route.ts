import { createSerwistRoute } from "@serwist/turbopack";

// Pre-cache do app shell: a pagina inicial e os assets de build.
export const { dynamic, dynamicParams, revalidate, generateStaticParams, GET } =
  createSerwistRoute({
    additionalPrecacheEntries: [{ url: "/", revision: process.env.VERCEL_GIT_COMMIT_SHA ?? "v1" }],
    swSrc: "src/app/sw.ts",
    useNativeEsbuild: true,
  });
