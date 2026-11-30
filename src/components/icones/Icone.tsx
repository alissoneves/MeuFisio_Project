import type { ReactNode, SVGProps } from "react";

export type NomeIcone =
  | "logo"
  | "investigar"
  | "avaliar"
  | "glossario"
  | "casos"
  | "inicio"
  | "buscar"
  | "perfil"
  | "corpo"
  | "ortopedia"
  | "neurologica"
  | "cardiorrespiratoria"
  | "pelvica"
  | "pediatrica"
  | "geriatria"
  | "alerta"
  | "video"
  | "check"
  | "hoje"
  | "agenda"
  | "pacientes"
  | "mais"
  | "financeiro"
  | "adicionar";

export const CAMINHOS: Record<NomeIcone, ReactNode> = {
  logo: (
    <>
      <circle cx="12" cy="4.5" r="2.2" fill="currentColor" stroke="none" />
      <path d="M4 9.5c3 1.5 5 1.8 8 1.8s5-.3 8-1.8" />
      <path d="M12 11.3v4.2l-3.5 6" />
      <path d="M12 15.5l3.5 6" />
    </>
  ),
  investigar: (
    <>
      <circle cx="8" cy="4" r="2" />
      <path d="M4 9.5c1.6.8 2.7 1 4 1s2.4-.2 4-1" />
      <path d="M8 10.5V15l-2 5" />
      <path d="M8 15l2 5" />
      <circle cx="16.5" cy="15" r="3.5" />
      <path d="M19 17.5l2.5 2.5" />
    </>
  ),
  avaliar: (
    <>
      <rect x="5" y="4" width="14" height="17" rx="2.5" />
      <path d="M9 4V3h6v1" />
      <path d="M8.5 11l2 2 4-4" />
      <path d="M8.5 17h7" />
    </>
  ),
  glossario: (
    <>
      <path d="M3 5.5c3-1 6-1 9 1v13c-3-2-6-2-9-1z" />
      <path d="M21 5.5c-3-1-6-1-9 1v13c3-2 6-2 9-1z" />
      <path d="M15 13l1.5-4 1.5 4M15.5 11.8h2" />
    </>
  ),
  casos: (
    <>
      <rect x="5" y="4" width="14" height="17" rx="2.5" />
      <path d="M9 4V3h6v1" />
      <path d="M8.5 10h7M8.5 13.5h7M8.5 17h4" />
    </>
  ),
  inicio: <path d="M4 11l8-7 8 7v9a1 1 0 0 1-1 1h-4v-6h-6v6H5a1 1 0 0 1-1-1z" />,
  buscar: (
    <>
      <circle cx="11" cy="11" r="6.5" />
      <path d="M16 16l4.5 4.5" />
    </>
  ),
  perfil: (
    <>
      <circle cx="12" cy="8" r="4" />
      <path d="M4.5 20.5c1.5-4 4.3-5.5 7.5-5.5s6 1.5 7.5 5.5" />
    </>
  ),
  corpo: (
    <>
      <circle cx="12" cy="4" r="2.2" />
      <path d="M8 7.5h8M8 7.5L6 14M16 7.5l2 6.5M9.5 7.5L9 14.5l-1 6M14.5 7.5l.5 7 1 6" />
      <circle cx="9" cy="9" r="1.2" fill="currentColor" />
    </>
  ),
  ortopedia: (
    <path d="M8 6.5a2.2 2.2 0 1 0-2.5 2.6L15 18.5a2.2 2.2 0 1 0 2.6 2.5 2.2 2.2 0 1 0 1-3.6L9.1 8a2.2 2.2 0 1 0-1-1.5z" />
  ),
  neurologica: (
    <>
      <path d="M12 5a3 3 0 0 0-5.5-1.5A3 3 0 0 0 4 8a3 3 0 0 0 .5 5A3.5 3.5 0 0 0 9 18.5 3 3 0 0 0 12 20z" />
      <path d="M12 5a3 3 0 0 1 5.5-1.5A3 3 0 0 1 20 8a3 3 0 0 1-.5 5 3.5 3.5 0 0 1-4.5 5.5A3 3 0 0 1 12 20z" />
      <path d="M12 5v15M8 9.5c1.2 0 2 .8 2 2M16 9.5c-1.2 0-2 .8-2 2" />
    </>
  ),
  cardiorrespiratoria: (
    <>
      <path d="M12 4v7" />
      <path d="M12 9c-1 1-2 1.5-3 1.5" />
      <path d="M12 9c1 1 2 1.5 3 1.5" />
      <path d="M9 7.5C6 7 4 11 4 15c0 3 1.5 4.5 3.5 4.5S11 18 11 15v-4" />
      <path d="M15 7.5c3-.5 5 3.5 5 7.5 0 3-1.5 4.5-3.5 4.5S13 18 13 15v-4" />
    </>
  ),
  pelvica: (
    <>
      <path d="M4 6c0 4 2 6 4 7l1 5h6l1-5c2-1 4-3 4-7" />
      <path d="M4 6c3 1.5 5 2 8 2s5-.5 8-2" />
      <circle cx="12" cy="14" r="1.6" />
    </>
  ),
  pediatrica: (
    <>
      <circle cx="12" cy="9" r="5" />
      <path d="M10 8.5h.01M14 8.5h.01" />
      <path d="M10.3 11c1 .8 2.4.8 3.4 0" />
      <path d="M12 4c0-1 .8-1.5 1.5-1" />
      <path d="M7 20c1-3 3-4.5 5-4.5s4 1.5 5 4.5" />
    </>
  ),
  geriatria: (
    <>
      <circle cx="10" cy="4" r="2" />
      <path d="M10 7l-1 6 2 3 1 5" />
      <path d="M9 13l-2 8" />
      <path d="M10 8l3 3" />
      <path d="M15 10.5c1.5 0 2 1 2 2V21" />
    </>
  ),
  alerta: (
    <>
      <path d="M12 3.5l9.5 16.5h-19z" />
      <path d="M12 10v4.5" />
      <path d="M12 17.4h.01" />
    </>
  ),
  video: (
    <>
      <rect x="3" y="5.5" width="18" height="13" rx="3" />
      <path d="M10.5 9.5v5l4-2.5z" />
    </>
  ),
  check: <path d="M5 12.5l4.5 4.5L19 7.5" />,
  hoje: (
    <>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
    </>
  ),
  agenda: (
    <>
      <rect x="3" y="5" width="18" height="16" rx="3" />
      <path d="M3 10h18M8 3v4M16 3v4" />
    </>
  ),
  pacientes: (
    <>
      <circle cx="9" cy="8" r="3.5" />
      <path d="M2.5 20c.8-3.6 3.4-5.5 6.5-5.5s5.7 1.9 6.5 5.5" />
      <path d="M16 4.5a3.5 3.5 0 0 1 0 7M18.5 14.8c1.6.8 2.6 2.5 3 5.2" />
    </>
  ),
  mais: (
    <>
      <circle cx="6" cy="12" r="1.3" fill="currentColor" />
      <circle cx="12" cy="12" r="1.3" fill="currentColor" />
      <circle cx="18" cy="12" r="1.3" fill="currentColor" />
    </>
  ),
  financeiro: (
    <>
      <rect x="3" y="6" width="18" height="13" rx="2.5" />
      <path d="M3 10h18" />
      <circle cx="16.5" cy="14.5" r="1.3" fill="currentColor" />
    </>
  ),
  adicionar: <path d="M12 5v14M5 12h14" />,
};

export const NOMES_ICONES = Object.keys(CAMINHOS) as NomeIcone[];

type Props = {
  nome: NomeIcone;
  tamanho?: number;
} & Omit<SVGProps<SVGSVGElement>, "width" | "height">;

export function Icone({ nome, tamanho = 24, ...resto }: Props) {
  return (
    <svg
      width={tamanho}
      height={tamanho}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      {...resto}
    >
      {CAMINHOS[nome]}
    </svg>
  );
}
