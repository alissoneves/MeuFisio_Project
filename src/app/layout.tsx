import type { Metadata, Viewport } from "next";
import { Manrope } from "next/font/google";
import "./globals.css";
import { RegistroSW } from "@/components/RegistroSW";

const manrope = Manrope({ subsets: ["latin"], variable: "--fonte-manrope", display: "swap" });

export const metadata: Metadata = {
  title: "MeuFisio",
  description: "Agenda, prontuário e financeiro para fisioterapeutas.",
  applicationName: "MeuFisio",
  icons: {
    icon: [
      { url: "/icone.svg", type: "image/svg+xml" },
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
    ],
    // O iPhone ignora SVG: este PNG é o ícone ao salvar na tela inicial.
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
  appleWebApp: { capable: true, title: "MeuFisio", statusBarStyle: "black-translucent" },
};

export const viewport: Viewport = {
  themeColor: "#0f2a22",
  width: "device-width",
  initialScale: 1,
};

// Aplica o tema salvo antes da primeira pintura (sem valor salvo, segue o sistema).
const SCRIPT_TEMA = `try{var t=localStorage.getItem("meufisio-tema");if(t==="claro"||t==="escuro"){document.documentElement.dataset.tema=t}}catch(e){}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR" className={manrope.variable} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: SCRIPT_TEMA }} />
      </head>
      <body className="min-h-screen">
        <RegistroSW>{children}</RegistroSW>
      </body>
    </html>
  );
}
