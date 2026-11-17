import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "MeuFisio",
    short_name: "MeuFisio",
    description: "Assistente de raciocínio clínico para estudantes de fisioterapia.",
    lang: "pt-BR",
    start_url: "/",
    display: "standalone",
    background_color: "#0d1714",
    theme_color: "#0a8a5f",
    icons: [
      { src: "/icone.svg", sizes: "any", type: "image/svg+xml", purpose: "any" },
      { src: "/icone.svg", sizes: "any", type: "image/svg+xml", purpose: "maskable" },
    ],
  };
}
