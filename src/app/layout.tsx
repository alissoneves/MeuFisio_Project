import type { Metadata, Viewport } from "next";
import "./globals.css";
import { RegistroSW } from "@/components/RegistroSW";

export const metadata: Metadata = {
  title: "MeuFisio",
  description: "Assistente de raciocínio clínico para estudantes de fisioterapia.",
  applicationName: "MeuFisio",
};

export const viewport: Viewport = {
  themeColor: "#0a8a5f",
  width: "device-width",
  initialScale: 1,
};

// Aplica o tema salvo antes da primeira pintura (sem valor salvo, segue o sistema).
const SCRIPT_TEMA = `try{var t=localStorage.getItem("meufisio-tema");if(t==="claro"||t==="escuro"){document.documentElement.dataset.tema=t}}catch(e){}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: SCRIPT_TEMA }} />
      </head>
      <body className="min-h-screen">
        <RegistroSW>{children}</RegistroSW>
      </body>
    </html>
  );
}
