import { useId } from "react";
import { CAMINHOS, type NomeIcone } from "./Icone";

type Props = { nome: NomeIcone; tamanho?: number };

/** Icone com traco em gradiente (acento -> acento-2). */
export function IconeGradiente({ nome, tamanho = 24 }: Props) {
  const id = useId();
  const ref = `grad-${id.replace(/:/g, "")}`;
  return (
    <svg
      width={tamanho}
      height={tamanho}
      viewBox="0 0 24 24"
      fill="none"
      stroke={`url(#${ref})`}
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      style={{ color: "#3ee6a8" }}
    >
      <defs>
        <linearGradient id={ref} x1="0" y1="0" x2="24" y2="24" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#3ee6a8" />
          <stop offset="1" stopColor="#1fb6d4" />
        </linearGradient>
      </defs>
      {CAMINHOS[nome]}
    </svg>
  );
}
