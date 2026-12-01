import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "MeuFisio",
    short_name: "MeuFisio",
    description: "Agenda, prontuário e financeiro para fisioterapeutas.",
    lang: "pt-BR",
    start_url: "/",
    display: "standalone",
    background_color: "#0d1714",
    theme_color: "#0f2a22",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
      { src: "/icone.svg", sizes: "any", type: "image/svg+xml", purpose: "any" },
    ],
  };
}
